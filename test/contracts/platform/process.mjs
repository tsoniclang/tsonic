import { tags } from "./tags.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dlopen } from "node:ffi";
import { realpathSync, statSync } from "node:fs";
import { userInfo } from "node:os";

const span = ["buffer", "uint64"];
const flag = "uint8", number = "uint32", signed = "int32";
const definitions = {
    programArguments: [], executablePath: [], changeDirectory: span, abortProgram: [], finishProgram: [signed],
    processNumber: [flag], identityNumber: [flag, flag], signalProcess: [signed, signed],
    setNumber: [flag, flag, number], groupNumbers: [], setSupplementary: span, initializeGroups: [...span, number],
    addressLimit: [], resourceNumbers: [flag], taskSnapshot: [], accountNumber: [...span, flag],
    lookup: [number], resolve: [...span, flag], zone: ["int64", flag]
};

function moduleOf(name) {
    if (name === "zone") return ["date"];
    if (name === "lookup" || name === "resolve") return ["system", "accounts"];
    return ["process"];
}

export function checkProcess(file, names) {
    const entries = Object.fromEntries(Object.keys(definitions).map(name => [name, names.entry([...moduleOf(name), name])]));
    const child = mode => spawnSync("/bin/sh", ["-c", 'ulimit -c 0 && exec "$@"', "probe",
        process.execPath, import.meta.filename, file, mode, "ü-猫"], {
        encoding: "utf8", timeout: 10000,
        env: { ...process.env, TZ: "UTC", TSONIC_OPERATIONS: JSON.stringify({ ...entries, take: names.take }) }
    });
    const normal = child("observe");
    assert.equal(normal.status, 0, normal.stderr || String(normal.error || normal.signal));
    const exit = child("finish");
    assert.equal(exit.status, 47, exit.stderr);
    const stopped = child("abort");
    assert.equal(stopped.signal, "SIGABRT", stopped.stderr);
}

function open(file, names) {
    const calls = Object.entries(definitions).map(([name, inputs]) =>
        [names[name], { return: number, arguments: [...inputs, ...span] }]);
    calls.push([names.take, { return: number, arguments: ["uint64", "uint64", ...span] }]);
    return dlopen(file, Object.fromEntries(calls));
}

function invoke(host, names) {
    return (key, inputs = [], status = 0, capacity = 24) => {
        const reply = Buffer.alloc(capacity, 77);
        const received = host.functions[names[key]](...inputs, reply, BigInt(capacity));
        assert.equal(received, status, key + " returned status " + received);
        if (received === 0) return reply;
        const size = reply.readBigUInt64LE(16);
        assert(size > 0n && size <= 1024n * 1024n);
        const result = Buffer.alloc(Number(size));
        assert.equal(host.functions[names.take](reply.readBigUInt64LE(), reply.readBigUInt64LE(8), result, size), 0);
        return result;
    };
}

function text(value) {
    const data = Buffer.from(value);
    return [data, BigInt(data.length)];
}

function read(data) {
    let offset = 0;
    return {
        word() { const n = data.readBigInt64LE(offset); offset += 8; return n; },
        tag() { const n = data.readUInt32LE(offset); offset += 4; return n; },
        text() {
            const n = Number(this.word());
            assert(n >= 0 && offset + n <= data.length);
            const value = data.toString("utf8", offset, offset + n);
            offset += n;
            return value;
        },
        finish() { assert.equal(offset, data.length); }
    };
}

function account(call) {
    const user = userInfo();
    const input = read(call("lookup", [user.uid], 1));
    assert.equal(input.word(), BigInt(user.gid));
    assert.equal(input.text(), user.homedir);
    const shell = tags("system/accounts", "lookup", null, "shell");
    assert.equal(input.tag(), user.shell ? shell.some : shell.none);
    if (user.shell) assert.equal(input.text(), user.shell);
    assert.equal(input.word(), BigInt(user.uid));
    assert.equal(input.text(), user.username);
    input.finish();
    for (const name of ["resolve", "accountNumber"]) {
        assert.equal(call(name, [...text(user.username), 1]).readUInt32LE(), user.uid);
    }
    const zone = call("zone", [0n, 0], 1);
    const time = read(zone.subarray(0, -4));
    assert.equal(time.text(), "UTC");
    time.finish();
    assert.equal(zone.readInt32LE(zone.length - 4), 0);
}

function identity(call) {
    for (const parent of [0, 1]) {
        assert.equal(call("processNumber", [parent]).readInt32LE(), parent ? process.ppid : process.pid);
    }
    for (const user of [0, 1]) {
        const actual = call("identityNumber", [user, 0]).readUInt32LE();
        assert.equal(actual, user ? process.getuid() : process.getgid());
    }
    assert.equal(call("signalProcess", [process.pid, 0])[0], 1);
    assert.deepEqual(call("setNumber", [1, 1, process.geteuid()]), Buffer.alloc(24));
    const groups = call("groupNumbers", [], 1);
    const list = read(groups);
    const values = Array.from({ length: Number(list.word()) }, () => list.tag());
    list.finish();
    assert.deepEqual(new Set([...values, process.getegid()]), new Set(process.getgroups()));
    assert.notEqual(process.geteuid(), 0);
    const failure = call("setSupplementary", [groups, BigInt(groups.length)], 2);
    assert.equal(failure.readInt32LE(8), 1);
    call("initializeGroups", [...text("invalid\0user"), process.getgid()], 2);
}

function resources(call) {
    const limit = call("addressLimit");
    const tag = tags("process", "addressLimit");
    if (limit.readUInt32LE() === tag.none) assert.deepEqual(limit.subarray(4), Buffer.alloc(20));
    else {
        assert.equal(limit.readUInt32LE(), tag.some);
        assert(limit.readBigInt64LE(4) >= 0n);
    }
    const usage = call("resourceNumbers", [0], 0, 132);
    assert.equal(usage.readUInt32LE(), tags("process", "resourceNumbers", null, "counters").some);
    assert(usage.readBigInt64LE(4) > 0n);
    assert(usage.readBigInt64LE(116) >= 0n && usage.readBigInt64LE(124) >= 0n);
    if (process.platform === "linux") {
        assert(call("taskSnapshot", [], 2).includes("Task snapshots require Darwin"));
    } else {
        assert(call("taskSnapshot").readBigInt64LE() > 0n);
    }
}

function observe(call) {
    const args = read(call("programArguments", [], 1));
    const values = Array.from({ length: Number(args.word()) }, () => args.text());
    args.finish();
    assert.deepEqual(values.slice(-2), ["observe", "ü-猫"]);
    const location = read(call("executablePath", [], 1));
    assert.equal(realpathSync(location.text()), realpathSync(process.execPath));
    location.finish();
    identity(call);
    resources(call);
    account(call);
    call("changeDirectory", text("/"));
    const here = statSync("."), root = statSync("/");
    assert.deepEqual([here.dev, here.ino], [root.dev, root.ino]);
}

if (import.meta.main) {
    const names = JSON.parse(process.env.TSONIC_OPERATIONS);
    using host = open(process.argv[2], names);
    const call = invoke(host, names);
    const mode = process.argv[3];
    if (mode === "finish") call("finishProgram", [47]);
    else if (mode === "abort") call("abortProgram");
    else observe(call);
}
