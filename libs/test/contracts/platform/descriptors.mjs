import { tags } from "./tags.mjs";
import assert from "node:assert/strict";
import { closeSync, openSync, readFileSync } from "node:fs";

const span = ["buffer", "uint64"];
export const descriptorEntries = [
    ["descriptor", "readAt", ["int32", ...span, "int64", ...span]],
    ["descriptor", "writeAt", ["int32", ...span, "int64", ...span]],
    ["descriptor", "readSome", ["int32", ...span, ...span]],
    ["descriptor", "writeSome", ["int32", ...span, ...span]],
    ["descriptor", "waitReady", [...span, ...span, "int32", ...span]],
];

function count(status, result, n) {
    assert.equal(status, 0);
    assert.equal(result.readUInt32LE(), tags("descriptor", "writeAt").some);
    assert.equal(result.readUInt32LE(4), n);
    assert.deepEqual(result.subarray(8), Buffer.alloc(16));
}

function bytes(fd, calls, claim) {
    const ticket = Buffer.alloc(24);
    const first = Buffer.from([0, 1, 2, 3, 255]);
    count(calls.writeSome(fd, first, 5n, ticket, 24n), ticket, 5);
    count(calls.writeAt(fd, Buffer.from("X"), 1n, 2n, ticket, 24n), ticket, 1);
    const buffer = Buffer.alloc(7, 77);
    count(calls.readAt(fd, buffer, 7n, 0n, ticket, 24n), ticket, 5);
    assert.deepEqual([...buffer], [0, 1, 88, 3, 255, 77, 77]);
    count(calls.readSome(fd, buffer, 7n, ticket, 24n), ticket, 0);
    count(calls.writeSome(fd, buffer, 0n, ticket, 24n), ticket, 0);
    count(calls.writeSome(fd, Buffer.from("!"), 1n, ticket, 24n), ticket, 1);
    buffer.fill(9);
    assert.equal(calls.readSome(-1, buffer, 7n, ticket, 24n), 2);
    assert.deepEqual(buffer, Buffer.alloc(7, 9));
    assert.equal(claim(ticket).readInt32LE(8), 9);
}

function poll(fd, waitReady, claim) {
    const descriptors = Buffer.alloc(16),
        flags = Buffer.alloc(10),
        ticket = Buffer.alloc(24);
    descriptors.writeBigUInt64LE(2n);
    descriptors.writeInt32LE(fd, 8);
    descriptors.writeInt32LE(fd, 12);
    flags.writeBigUInt64LE(2n);
    flags[9] = 1;
    assert.equal(waitReady(descriptors, 16n, flags, 10n, 0, ticket, 24n), 1);
    const indices = claim(ticket);
    assert.equal(indices.length, 16);
    assert.equal(indices.readBigUInt64LE(), 2n);
    assert.equal(indices.readUInt32LE(8), 0);
    assert.equal(indices.readUInt32LE(12), 1);
    flags[8] = 2;
    assert.equal(waitReady(descriptors, 16n, flags, 10n, 0, ticket, 24n), 3);
    flags[8] = 0;
    flags.writeBigUInt64LE(1n);
    assert.equal(waitReady(descriptors, 16n, flags, 9n, 0, ticket, 24n), 2);
    const failure = claim(ticket);
    const length = Number(failure.readBigUInt64LE(8));
    assert.equal(failure.subarray(16, 16 + length).toString(), "Invalid poll set");
}

export function checkDescriptors(host, names, claim, path) {
    const calls = Object.fromEntries(
        descriptorEntries.map(([module, name]) => [name, host.functions[names.entry([module, name])]]),
    );
    const fd = openSync(path, "wx+", 0o600);
    try {
        bytes(fd, calls, claim);
        poll(fd, calls.waitReady, claim);
        assert.deepEqual([...readFileSync(path)], [0, 1, 88, 3, 255, 33]);
    } finally {
        closeSync(fd);
    }
}
