import assert from "node:assert/strict";
import { dlopen } from "node:ffi";
import { resolve } from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { configuration } from "../scripts/configuration.mjs";

function open(file, symbols) {
    const u = "uint64",
        span = ["buffer", u];
    const call = (...args) => ({ return: "uint32", arguments: args });
    const names = ["retire", "balance", "total"];
    return dlopen(resolve(file), {
        [symbols.entry(["credits", "issue"])]: call("int64", ...span),
        [symbols.entry(["credits", "issuePair"])]: call("int64", "int64", ...span),
        [symbols.entry(["credits", "maybeIssue"])]: call("int64", ...span),
        [symbols.entry(["credits", "distribute"])]: call("int64", ...span),
        [symbols.finish]: call(u, u),
        ...Object.fromEntries(names.map(name => [symbols.entry(["credits", name]), call(...span, ...span)])),
        [symbols.take]: call(u, u, ...span),
        [symbols.release]: call(u, u),
    });
}

function bind(handle, symbols) {
    const functions = handle.functions;
    const fn = name => functions[symbols.entry(["credits", name])];
    const issue = amount => {
        const reply = Buffer.alloc(24, 119);
        assert.equal(fn("issue")(amount, reply, 24n), 0);
        assert.equal(reply.readBigUInt64LE(16), 0n);
        return reply.subarray(0, 16);
    };
    const call = (name, bytes, status) => {
        const reply = Buffer.alloc(24);
        assert.equal(fn(name)(bytes, BigInt(bytes.length), reply, 24n), status);
        if (status !== 2) {
            return reply;
        }
        const length = reply.readBigUInt64LE(16);
        assert(length < 4096n);
        const failure = Buffer.alloc(Number(length));
        assert.equal(functions[symbols.take](reply.readBigUInt64LE(), reply.readBigUInt64LE(8), failure, length), 0);
        return failure;
    };
    const batch = amount => {
        const reply = Buffer.alloc(24);
        assert.equal(fn("distribute")(amount, reply, 24n), 1);
        const slot = reply.readBigUInt64LE(),
            turn = reply.readBigUInt64LE(8),
            size = reply.readBigUInt64LE(16);
        assert.equal(size, 52n);
        const data = Buffer.alloc(Number(size));
        const take = (status, length = size) => assert.equal(functions[symbols.take](slot, turn, data, length), status);
        const release = status => assert.equal(functions[symbols.release](slot, turn), status);
        const finish = status => assert.equal(functions[symbols.finish](slot, turn), status);
        return { data, take, release, finish, slot, turn };
    };
    return { issue, call, fn, batch };
}

function stale(payload) {
    assert.notEqual(payload.readUInt32LE(), 0xffffffff);
    assert.equal(payload.readBigUInt64LE(8), 6n);
    assert.equal(payload.subarray(16, 22).toString(), "CLOSED");
    assert.equal(payload.subarray(30, 43).toString(), "Closed credit");
}

function check({ issue, call }) {
    const left = issue(7n),
        right = issue(5n);
    assert.equal(call("balance", left, 0).readBigInt64LE(), 7n);
    const list = Buffer.concat([Buffer.alloc(8), left, right, left]);
    list.writeBigUInt64LE(3n);
    assert.equal(call("total", list, 0).readBigInt64LE(), 19n);
    call("total", list.subarray(1), 3);
    call("retire", Buffer.alloc(16), 3);
    call("retire", left.subarray(1), 3);
    call("retire", left, 0);
    stale(call("total", list, 2));
    stale(call("retire", left, 2));
    assert.equal(call("balance", right, 0).readBigInt64LE(), 5n);
    call("retire", right, 0);
    const failed = issue(-1n);
    const failure = call("retire", failed, 2);
    assert.equal(failure.readUInt32LE(), 0xffffffff);
    stale(call("balance", failed, 2));
    let reused = false;
    for (let i = 0; i < 64; i++) {
        const other = issue(1n);
        if (other.readBigUInt64LE() === left.readBigUInt64LE()) {
            reused = true;
            assert(other.readBigUInt64LE(8) > left.readBigUInt64LE(8));
            stale(call("balance", left, 2));
        }
        call("retire", other, 0);
    }
    assert(reused);
}

function fixedOwners({ call, fn }) {
    const pair = Buffer.alloc(32);
    assert.equal(fn("issuePair")(23n, 42n, pair, 31n), 3);
    assert.equal(fn("issuePair")(23n, 42n, pair, 32n), 0);
    const a = pair.subarray(0, 16);
    const b = pair.subarray(16, 32);
    assert.notDeepEqual(a, b);
    assert.equal(call("balance", a, 0).readBigInt64LE(), 23n);
    call("retire", a, 0);
    assert.equal(call("balance", b, 0).readBigInt64LE(), 42n);
    call("retire", b, 0);
    const empty = Buffer.alloc(24, 33);
    assert.equal(fn("maybeIssue")(0n, empty, 24n), 0);
    assert.deepEqual(empty.subarray(4), Buffer.alloc(20));
    const full = Buffer.alloc(24, 33);
    assert.equal(fn("maybeIssue")(9n, full, 24n), 0);
    assert.notEqual(full.readUInt32LE(), empty.readUInt32LE());
    assert.equal(full.readUInt32LE(20), 0);
    const credit = full.subarray(4, 20);
    assert.equal(call("balance", credit, 0).readBigInt64LE(), 9n);
    call("retire", credit, 0);
}

function publication({ call, batch }) {
    const early = batch(2n);
    early.finish(3);
    early.take(3, 51n);
    early.release(0);
    early.release(3);
    early.take(3);
    const malformed = batch(3n);
    malformed.take(0);
    const left = malformed.data.subarray(8, 24);
    const right = malformed.data.subarray(24, 40);
    stale(call("balance", left, 2));
    stale(call("retire", right, 2));
    malformed.data[51] = 255;
    assert.throws(() => new TextDecoder("utf-8", { fatal: true }).decode(malformed.data.subarray(48)));
    malformed.release(0);
    malformed.finish(3);
    stale(call("balance", left, 2));
    stale(call("balance", right, 2));
    const ready = batch(6n);
    assert.equal(ready.slot, malformed.slot);
    assert(ready.turn > malformed.turn);
    malformed.finish(3);
    ready.take(0);
    ready.take(3);
    assert.equal(ready.data.readBigUInt64LE(), 2n);
    assert.equal(ready.data.readBigUInt64LE(40), 4n);
    assert.equal(ready.data.subarray(48).toString(), "pair");
    const a = ready.data.subarray(8, 24);
    const b = ready.data.subarray(24, 40);
    stale(call("balance", a, 2));
    stale(call("balance", b, 2));
    ready.finish(0);
    ready.finish(3);
    ready.release(3);
    assert.equal(call("balance", a, 0).readBigInt64LE(), 6n);
    assert.equal(call("balance", b, 0).readBigInt64LE(), 7n);
    call("retire", a, 0);
    call("retire", b, 0);
}

function race(file, key, settings) {
    return new Promise((accept, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { file, key, settings } });
        worker.once("message", accept);
        worker.once("error", reject);
        worker.once("exit", code => {
            if (code) {
                reject(Error("Worker stopped " + code));
            }
        });
    });
}

export async function checkCredits(file, settings) {
    const { symbols } = configuration(settings);
    using handle = open(file, symbols);
    const client = bind(handle, symbols);
    check(client);
    publication(client);
    fixedOwners(client);
    const key = client.issue(31n);
    const results = await Promise.all([race(file, key, settings), race(file, key, settings)]);
    assert.deepEqual(results.sort(), [0, 2]);
    stale(client.call("balance", key, 2));
}

if (!isMainThread && workerData?.key) {
    const { file, settings, key } = workerData;
    const { symbols } = configuration(settings);
    using handle = open(file, symbols);
    const out = Buffer.alloc(24);
    const status = bind(handle, symbols).fn("retire")(Buffer.from(key), 16n, out, 24n);
    if (status === 2) {
        assert.equal(handle.functions[symbols.release](out.readBigUInt64LE(), out.readBigUInt64LE(8)), 0);
    }
    parentPort.postMessage(status);
} else if (import.meta.main) {
    const [, , file, identity = "@example/vendor", version = "1.0.0"] = process.argv;
    await checkCredits(file, {
        identity,
        version,
        prefix: "service",
        instance: "project",
        systems: ["linux", "macos"],
        consumers: ["csharp", "mojo"],
        consumerPackage: "@example/client",
        provider: "sample:",
    });
}
