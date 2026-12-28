import { tags } from "./tags.mjs";
import assert from "node:assert/strict";
import { closeSync, writeSync } from "node:fs";

const span = ["buffer", "uint64"];
export const channelEntries = [
    ["bridge/rights", "channelPair", span],
    ["bridge/rights", "receiveHandles", ["int32", ...span, ...span]],
    ["worker_threads/native", "channelPair", span],
    ["worker_threads/native", "receiveHandles", [...span, ...span, ...span]]
];

function descriptors(entry) {
    const reply = Buffer.alloc(24);
    assert.equal(entry("bridge/rights", "channelPair")(reply, 24n), 0);
    const left = reply.readInt32LE(), right = reply.readInt32LE(4);
    try {
        assert(left >= 0 && right >= 0 && left !== right);
        assert.deepEqual(reply.subarray(8), Buffer.alloc(16));
        const tag = tags("bridge/rights", "receiveHandles");
        const read = entry("bridge/rights", "receiveHandles");
        const wire = Buffer.alloc(1024), data = Buffer.alloc(5, 9);
        assert.equal(read(right, data, 5n, wire, 1024n), 0);
        assert.equal(wire.readUInt32LE(), tag.none);
        assert.deepEqual(wire.subarray(4), Buffer.alloc(1020));
        assert.equal(writeSync(left, Buffer.from([7, 11])), 2);
        assert.equal(read(right, data, 5n, wire, 1024n), 0);
        assert.equal(wire.readUInt32LE(), tag.some);
        assert.equal(wire.readUInt32LE(4), 2);
        assert.equal(wire.readUInt32LE(1020), 0);
        assert.deepEqual(wire.subarray(8, 1020), Buffer.alloc(1012, 255));
        assert.deepEqual([...data], [7, 11, 9, 9, 9]);
    } finally {
        try { closeSync(left); } finally { closeSync(right); }
    }
}

function take(functions, names, ticket, expected) {
    const slot = ticket.readBigUInt64LE(), turn = ticket.readBigUInt64LE(8);
    const result = Buffer.alloc(expected.length);
    assert.equal(ticket.readBigUInt64LE(16), BigInt(result.length));
    let live = true;
    try {
        assert.equal(functions[names.take](slot, turn, result, BigInt(result.length)), 0);
        assert.deepEqual(result, expected);
        assert.equal(functions[names.finish](slot, turn), 0);
        live = false;
        assert.equal(functions[names.finish](slot, turn), 3);
    } finally {
        if (live) assert.equal(functions[names.release](slot, turn), 0);
    }
}

export function checkChannels(host, names) {
    const entry = (module, name) => host.functions[names.entry([...module.split("/"), name])];
    descriptors(entry);
    const pair = Buffer.alloc(32);
    const reply = Buffer.alloc(24);
    const close = endpoint => assert.equal(entry("bridge/io", "close")(endpoint, 16n, reply, 24n), 0);
    assert.equal(entry("worker_threads/native", "channelPair")(pair, 32n), 0);
    const left = pair.subarray(0, 16), right = pair.subarray(16);
    try {
        assert.notDeepEqual(left, right);
        const read = entry("worker_threads/native", "receiveHandles");
        const data = Buffer.alloc(4, 13);
        assert.equal(read(right, 16n, data, 4n, reply, 24n), 1);
        const tag = tags("worker_threads/native", "receiveHandles");
        take(host.functions, names, reply, Buffer.from([tag.none, 0, 0, 0]));
        const write = entry("bridge/io", "write");
        const position = Buffer.alloc(12);
        position.writeUInt32LE(tags("bridge/io", "write", 2).none);
        assert.equal(write(left, 16n, Buffer.from([19, 0]), 2n, position, 12n, reply, 24n), 0);
        assert.equal(reply.readUInt32LE(4), 2);
        assert.equal(read(right, 16n, data, 4n, reply, 24n), 1);
        const expected = Buffer.alloc(16);
        expected.writeUInt32LE(tag.some);
        expected.writeUInt32LE(2, 4);
        take(host.functions, names, reply, expected);
        assert.deepEqual([...data], [19, 0, 13, 13]);
    } finally {
        try { close(left); } finally { close(right); }
    }
}
