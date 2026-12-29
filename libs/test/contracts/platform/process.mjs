import { tags } from "./tags.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dlopen } from "node:ffi";
import { closeSync, readSync, realpathSync, statSync } from "node:fs";
import { constants, userInfo } from "node:os";
import { setTimeout as delay } from "node:timers/promises";

const span = ["buffer", "uint64"];
const flag = "uint8",
    number = "uint32",
    signed = "int32";
const definitions = {
    programArguments: [],
    executablePath: [],
    changeDirectory: span,
    abortProgram: [],
    finishProgram: [signed],
    processNumber: [flag],
    identityNumber: [flag, flag],
    signalProcess: [signed, signed],
    setNumber: [flag, flag, number],
    groupNumbers: [],
    setSupplementary: span,
    initializeGroups: [...span, number],
    addressLimit: [],
    resourceNumbers: [flag],
    taskSnapshot: [],
    accountNumber: [...span, flag],
    zone: ["int64", flag],
};

const state = {
    fileMask: span,
    signalSource: [signed],
    releaseSignal: [signed],
    transfer: [signed],
    acquire: span,
    release: span,
    descriptor: span,
    close: span,
};

function operation(name) {
    if (name === "zone") {
        return ["date", name];
    }
    if (name === "transfer") {
        return ["bridge", "signal", "signalSource"];
    }
    if (["acquire", "release", "descriptor", "close"].includes(name)) {
        return ["bridge", "io", name];
    }
    return ["process", name];
}

function child(file, names, mode, rows) {
    const entries = Object.fromEntries(Object.keys(rows).map(name => [name, names.entry(operation(name))]));
    return spawnSync(
        "/bin/sh",
        ["-c", 'ulimit -c 0 && exec "$@"', "probe", process.execPath, import.meta.filename, file, mode, "ü-猫"],
        {
            encoding: "utf8",
            timeout: 10000,
            env: { ...process.env, TZ: "UTC", TSONIC_OPERATIONS: JSON.stringify({ ...entries, take: names.take }) },
        },
    );
}

export function checkProcess(file, names) {
    const normal = child(file, names, "observe", definitions);
    assert.equal(normal.status, 0, normal.stderr || String(normal.error || normal.signal));
    const exit = child(file, names, "finish", definitions);
    assert.equal(exit.status, 47, exit.stderr);
    const stopped = child(file, names, "abort", definitions);
    assert.equal(stopped.signal, "SIGABRT", stopped.stderr);
}

export function checkProcessState(file, names) {
    const failures = [];
    for (const mode of ["mask", "signalSource", "transfer"]) {
        const result = child(file, names, mode, state);
        if (result.status !== 0) {
            failures.push(new Error(mode + " " + (result.stderr || result.error || result.signal)));
        }
    }
    if (failures.length) {
        throw new AggregateError(failures, "Process state checks failed");
    }
}

function open(file, names) {
    const calls = Object.entries(names.fileMask ? state : definitions).map(([name, inputs]) => [
        names[name],
        { return: number, arguments: [...inputs, ...span] },
    ]);
    calls.push([names.take, { return: number, arguments: ["uint64", "uint64", ...span] }]);
    return dlopen(file, Object.fromEntries(calls));
}

function invoke(host, names) {
    return (key, inputs = [], status = 0, capacity = 24) => {
        const reply = Buffer.alloc(capacity, 77);
        const received = host.functions[names[key]](...inputs, reply, BigInt(capacity));
        if (received !== 2) {
            assert.equal(received, status, key + " returned status " + received);
        }
        if (received === 0) {
            return reply;
        }
        const size = reply.readBigUInt64LE(16);
        assert(size > 0n && size <= 1024n * 1024n);
        const result = Buffer.alloc(Number(size));
        assert.equal(host.functions[names.take](reply.readBigUInt64LE(), reply.readBigUInt64LE(8), result, size), 0);
        if (received === 2 && status !== 2) {
            assert.fail(key + " " + failure(result).message);
        }
        return result;
    };
}

function text(value) {
    const data = Buffer.from(value);
    return [data, BigInt(data.length)];
}

export function read(data) {
    let offset = 0;
    return {
        word() {
            const n = data.readBigInt64LE(offset);
            offset += 8;
            return n;
        },
        tag() {
            const n = data.readUInt32LE(offset);
            offset += 4;
            return n;
        },
        byte() {
            return data.readUInt8(offset++);
        },
        real() {
            const n = data.readDoubleLE(offset);
            offset += 8;
            return n;
        },
        text() {
            const n = Number(this.word());
            assert(n >= 0 && offset + n <= data.length);
            const value = data.toString("utf8", offset, offset + n);
            offset += n;
            return value;
        },
        finish() {
            assert.equal(offset, data.length);
        },
    };
}

function account(call) {
    const user = userInfo();
    assert.equal(call("accountNumber", [...text(user.username), 1]).readUInt32LE(), user.uid);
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
    if (limit.readUInt32LE() === tag.none) {
        assert.deepEqual(limit.subarray(4), Buffer.alloc(20));
    } else {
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
    const here = statSync("."),
        root = statSync("/");
    assert.deepEqual([here.dev, here.ino], [root.dev, root.ino]);
}

function failure(bytes) {
    const fields = read(bytes);
    fields.tag();
    const kind = fields.tag();
    assert(kind <= 2);
    const code = kind === 0 ? fields.tag() : kind === 2 ? fields.text() : null;
    const message = fields.text();
    fields.text();
    fields.finish();
    return { code, message };
}

function checkMask(call) {
    const tag = tags("process", "fileMask", 0);
    function mask(value) {
        const input = Buffer.alloc(8);
        input.writeUInt32LE(value === null ? tag.none : tag.some);
        if (value !== null) {
            input.writeUInt32LE(value, 4);
        }
        return call("fileMask", [input, 8n]).readUInt32LE();
    }
    const before = process.umask(0o027);
    try {
        assert.equal(mask(null), 0o027);
        assert.equal(mask(0o7772), 0o027);
        assert.equal(mask(null), 0o772);
        assert.equal(process.umask(0o022), 0o772);
        assert.equal(mask(null), 0o022);
    } finally {
        process.umask(before);
    }
}

function openSignal(call, kind, signal) {
    const value = call(kind, [signal]);
    if (kind === "transfer") {
        const fd = value.readInt32LE();
        return {
            fd,
            close() {
                closeSync(fd);
            },
        };
    }
    const key = [value.subarray(0, 16), 16n];
    const lease = [call("acquire", key).subarray(0, 16), 16n];
    const fd = call("descriptor", lease).readInt32LE();
    return {
        fd,
        close() {
            call("release", lease);
            call("close", key);
        },
    };
}

function drained(fd) {
    assert.throws(
        () => readSync(fd, Buffer.alloc(1)),
        error => error.code === "EAGAIN" || error.code === "EWOULDBLOCK",
    );
}

async function checkSignal(call, kind) {
    const signal = constants.signals.SIGUSR2;
    const invalid = failure(call(kind, [0], 2));
    assert.equal(invalid.code, constants.errno.EINVAL, invalid.message);
    let delivered = 0;
    const previous = () => delivered++;
    process.on("SIGUSR2", previous);
    const port = openSignal(call, kind, signal);
    try {
        const busy = failure(call(kind, [signal], 2));
        assert.equal(busy.code, constants.errno.EBUSY, busy.message);
        drained(port.fd);
        process.kill(process.pid, "SIGUSR2");
        const data = Buffer.alloc(1);
        assert.equal(readSync(port.fd, data), 1);
        assert.equal(data[0], 1);
        process.kill(process.pid, "SIGUSR2");
        await delay(5);
        assert.equal(delivered, 0);
        call("releaseSignal", [signal]);
        const again = openSignal(call, kind, signal);
        try {
            drained(again.fd);
            call("releaseSignal", [signal]);
            process.kill(process.pid, "SIGUSR2");
            for (let i = 0; !delivered && i < 100; i++) {
                await delay(10);
            }
            assert.equal(delivered, 1);
            drained(again.fd);
        } finally {
            again.close();
        }
    } finally {
        process.off("SIGUSR2", previous);
        port.close();
    }
}

if (import.meta.main) {
    const names = JSON.parse(process.env.TSONIC_OPERATIONS);
    using host = open(process.argv[2], names);
    const call = invoke(host, names);
    const mode = process.argv[3];
    if (mode === "finish") {
        call("finishProgram", [47]);
    } else if (mode === "abort") {
        call("abortProgram");
    } else if (mode === "mask") {
        checkMask(call);
    } else if (mode === "signalSource" || mode === "transfer") {
        await checkSignal(call, mode);
    } else {
        observe(call);
    }
}
