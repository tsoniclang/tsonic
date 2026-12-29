import { tags } from "./tags.mjs";
import assert from "node:assert/strict";
import { existsSync, fstatSync, readFileSync, statSync } from "node:fs";

const span = ["buffer", "uint64"];
const create = [...span, "uint32", "uint32", ...span];
const io = "bridge/io";
export const endpointEntries = [
    ["fs", "open", create],
    ["fs", "statFile", [...span, ...span]],
    ["fs", "syncFile", [...span, ...span]],
    ["fs", "truncateOpen", [...span, "int64", ...span]],
    ["bridge/mode", "pathMode", [...span, "uint32", ...span]],
    ["bridge/mode", "endpointMode", [...span, "uint32", ...span]],
    [io, "standard", ["int32", ...span]],
    [io, "close", [...span, ...span]],
    [io, "acquire", [...span, ...span]],
    [io, "release", [...span, ...span]],
    [io, "descriptor", [...span, ...span]],
    [io, "read", [...span, ...span, ...span, ...span]],
    [io, "write", [...span, ...span, ...span, ...span]],
    [io, "waitReady", [...span, ...span, "int32", ...span]],
];

function text(path) {
    const bytes = Buffer.from(path);
    return [bytes, BigInt(bytes.length)];
}

function fresh(open, claim, path) {
    const result = Buffer.alloc(24, 99);
    const create = 1 | 2 | 4 | 32;
    assert.equal(open(...text(path), create, 0o640, result, 23n), 3);
    assert.equal(existsSync(path), false);
    assert.equal(open(...text(path), 1, 0, result, 24n), 2);
    assert.equal(claim(result).readInt32LE(8), 2);
    assert.equal(open(...text(path), create, 0o640, result, 24n), 0);
    return result;
}

function token(result) {
    assert(result.readBigUInt64LE() > 0n);
    assert(result.readBigUInt64LE(8) > 0n);
    assert.deepEqual(result.subarray(16), Buffer.alloc(8));
    return result.subarray(0, 16);
}

function stale(entry, key, claim, message) {
    const reply = Buffer.alloc(24);
    assert.equal(entry(key, 16n, reply, 24n), 2);
    const detail = claim(reply);
    assert.equal(detail.readBigUInt64LE(8), 5n);
    assert.equal(detail.subarray(16, 21).toString(), "EBADF");
    const size = Number(detail.readBigUInt64LE(21));
    assert.equal(detail.subarray(29, 29 + size).toString(), message);
}

function leases(calls, port, claim) {
    const reply = Buffer.alloc(24);
    assert.equal(calls.acquire(port, 16n, reply, 24n), 0);
    const lease = token(reply);
    const result = Buffer.alloc(24);
    assert.equal(calls.close(lease, 16n, result, 24n), 3);
    assert.equal(calls.release(port, 16n, result, 24n), 3);
    assert.equal(calls.release(lease, 16n, result, 23n), 3);
    assert.equal(calls.release(lease, 16n, result, 24n), 0);
    stale(calls.release, lease, claim, "Closed lease");
    stale(calls.descriptor, lease, claim, "Closed lease");
}

function closeWithLease(calls, port, claim, path) {
    const reply = Buffer.alloc(24);
    assert.equal(calls.acquire(port, 16n, reply, 24n), 0);
    const lease = token(reply);
    const result = Buffer.alloc(24);
    let descriptor;
    try {
        assert.equal(calls.descriptor(lease, 16n, result, 24n), 0);
        descriptor = result.readInt32LE();
        assert.equal(calls.close(port, 16n, result, 24n), 0);
        stale(calls.acquire, port, claim, "Closed endpoint");
        assert.equal(calls.descriptor(lease, 16n, result, 24n), 0);
        assert.equal(result.readInt32LE(), descriptor);
        assert.equal(fstatSync(descriptor).ino, statSync(path).ino);
    } finally {
        assert.equal(calls.release(lease, 16n, result, 24n), 0);
    }
    assert.throws(() => fstatSync(descriptor), { code: "EBADF" });
}

function bytes(calls, port, claim) {
    const reply = Buffer.alloc(24);
    const position = Buffer.alloc(12);
    position.writeUInt32LE(tags("bridge/io", "write", 2).some);
    const data = Buffer.from([0, 255, 1, 2, 3]);
    assert.equal(calls.write(port, 16n, data, 5n, position, 12n, reply, 24n), 0);
    assert.equal(reply.readUInt32LE(4), 5);
    const result = Buffer.alloc(6, 88);
    assert.equal(calls.read(port, 16n, result, 6n, position, 12n, reply, 24n), 0);
    assert.equal(reply.readUInt32LE(4), 5);
    assert.deepEqual([...result], [...data, 88]);
    const ports = Buffer.alloc(40),
        writing = Buffer.alloc(10);
    ports.writeBigUInt64LE(2n);
    port.copy(ports, 8);
    port.copy(ports, 24);
    writing.writeBigUInt64LE(2n);
    writing[9] = 1;
    assert.equal(calls.waitReady(ports, 40n, writing, 10n, 0, reply, 24n), 1);
    const indices = claim(reply);
    assert.equal(indices.readBigUInt64LE(), 2n);
    assert.equal(indices.readUInt32LE(8), 0);
    assert.equal(indices.readUInt32LE(12), 1);
}

function files(calls, port, path) {
    const reply = Buffer.alloc(24),
        stat = Buffer.alloc(64);
    assert.equal(calls.endpointMode(port, 16n, 0o600, reply, 24n), 0);
    assert.equal(statSync(path).mode & 0o777, 0o600);
    assert.equal(calls.pathMode(...text(path), 0o640, reply, 24n), 0);
    assert.equal(calls.truncateOpen(port, 16n, 3n, reply, 24n), 0);
    assert.equal(calls.syncFile(port, 16n, reply, 24n), 0);
    assert.equal(calls.statFile(port, 16n, stat, 64n), 0);
    assert.equal(stat.readBigInt64LE() & 0o777n, 0o640n);
    assert.equal(stat.readBigInt64LE(8), 3n);
    assert.deepEqual([...readFileSync(path)], [0, 255, 1]);
}

export function checkEndpoints(host, names, claim, path) {
    const calls = Object.fromEntries(
        endpointEntries.map(([module, name]) => [name, host.functions[names.entry([...module.split("/"), name])]]),
    );
    const port = token(fresh(calls.open, claim, path));
    const reply = Buffer.alloc(24);
    try {
        assert.equal(calls.close(port, 16n, reply, 23n), 3);
        leases(calls, port, claim);
        bytes(calls, port, claim);
        files(calls, port, path);
    } finally {
        closeWithLease(calls, port, claim, path);
    }
    stale(calls.close, port, claim, "Closed endpoint");
    const before = fstatSync(0);
    assert.equal(calls.standard(0, reply, 24n), 0);
    assert.equal(calls.close(token(reply), 16n, Buffer.alloc(24), 24n), 0);
    assert.equal(fstatSync(0).ino, before.ino);
}
