import { tags } from "./tags.mjs";
import assert from "node:assert/strict";
import { closeSync, fstatSync, openSync, statSync, writeSync } from "node:fs";

const span = ["buffer", "uint64"];
export const channelEntries = [
    ["bridge/rights", "channelPair", span],
    ["bridge/rights", "sendHandles", ["int32", ...span, ...span, ...span]],
    ["bridge/rights", "receiveHandles", ["int32", ...span, ...span]],
    ["worker_threads/native", "channelPair", span],
    ["worker_threads/native", "sendHandles", [...span, ...span, ...span, ...span]],
    ["worker_threads/native", "receiveHandles", [...span, ...span, ...span]],
];

function send(entry, module, port, handles) {
    const reply = Buffer.alloc(24);
    const header = Buffer.from([11, 62, 71, 95]);
    const input = header.subarray(1, 3);
    const args = typeof port === "number" ? [port] : [port, 16n];
    const call = entry(module, "sendHandles");
    assert.equal(call(...args, input, 2n, handles, BigInt(handles.length), reply, 24n), 0);
    assert.equal(reply.readUInt32LE(), tags(module, "sendHandles").some);
    assert.equal(reply.readUInt32LE(4), 2);
    assert.deepEqual([...header], [11, 62, 71, 95]);
}

function transferFile(entry, left, right) {
    const handles = Buffer.alloc(12),
        data = Buffer.alloc(4, 11),
        wire = Buffer.alloc(1024);
    handles.writeBigUInt64LE(1n);
    const source = openSync(import.meta.filename, "r");
    try {
        handles.writeInt32LE(source, 8);
        send(entry, "bridge/rights", left, handles);
        assert.equal(fstatSync(source).ino, statSync(import.meta.filename).ino);
    } finally {
        closeSync(source);
    }
    assert.equal(entry("bridge/rights", "receiveHandles")(right, data, 4n, wire, 1024n), 0);
    assert.equal(wire.readUInt32LE(), tags("bridge/rights", "receiveHandles").some);
    assert.equal(wire.readUInt32LE(1020), 1);
    const received = wire.readInt32LE(8);
    try {
        assert.equal(wire.readUInt32LE(4), 2);
        assert.deepEqual([...data], [62, 71, 11, 11]);
        assert.equal(fstatSync(received).ino, statSync(import.meta.filename).ino);
        assert.deepEqual(wire.subarray(12, 1020), Buffer.alloc(1008, 255));
    } finally {
        closeSync(received);
    }
}

function descriptors(entry) {
    const reply = Buffer.alloc(24);
    assert.equal(entry("bridge/rights", "channelPair")(reply, 24n), 0);
    const left = reply.readInt32LE(),
        right = reply.readInt32LE(4);
    try {
        assert(left >= 0 && right >= 0 && left !== right);
        assert.deepEqual(reply.subarray(8), Buffer.alloc(16));
        const tag = tags("bridge/rights", "receiveHandles");
        const read = entry("bridge/rights", "receiveHandles");
        const wire = Buffer.alloc(1024),
            data = Buffer.alloc(5, 9);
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
        transferFile(entry, left, right);
    } finally {
        try {
            closeSync(left);
        } finally {
            closeSync(right);
        }
    }
}

function take(functions, names, ticket, expected) {
    const slot = ticket.readBigUInt64LE(),
        turn = ticket.readBigUInt64LE(8);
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
        if (live) {
            assert.equal(functions[names.release](slot, turn), 0);
        }
    }
}

function sendFile(entry, port, close) {
    const path = Buffer.from(import.meta.filename);
    const key = Buffer.alloc(24);
    assert.equal(entry("fs", "open")(path, BigInt(path.length), 1, 0, key, 24n), 0);
    try {
        const handles = Buffer.alloc(24);
        handles.writeBigUInt64LE(1n);
        key.copy(handles, 8, 0, 16);
        send(entry, "worker_threads/native", port, handles);
    } finally {
        close(key);
    }
}

function receiveFile(entry, port, calls, claim, commit) {
    const data = Buffer.alloc(3, 15),
        reply = Buffer.alloc(24);
    assert.equal(entry("worker_threads/native", "receiveHandles")(port, 16n, data, 3n, reply, 24n), 1);
    const slot = reply.readBigUInt64LE(),
        turn = reply.readBigUInt64LE(8);
    let pending = true;
    try {
        const result = Buffer.alloc(32);
        assert.equal(reply.readBigUInt64LE(16), 32n);
        assert.equal(calls.take(slot, turn, result, 32n), 0);
        assert.deepEqual([...data], [62, 71, 15]);
        assert.equal(result.readUInt32LE(), tags("worker_threads/native", "receiveHandles").some);
        assert.equal(result.readUInt32LE(4), 2);
        assert.equal(result.readBigUInt64LE(8), 1n);
        const key = result.subarray(16);
        const acquire = entry("bridge/io", "acquire");
        const unavailable = () => {
            assert.equal(acquire(key, 16n, reply, 24n), 2);
            assert.equal(claim(reply).toString("utf8", 16, 21), "EBADF");
        };
        unavailable();
        assert.equal((commit ? calls.finish : calls.release)(slot, turn), 0);
        pending = false;
        if (!commit) {
            return unavailable();
        }
        try {
            const stat = Buffer.alloc(64);
            assert.equal(entry("fs", "statFile")(key, 16n, stat, 64n), 0);
            assert.equal(stat.readBigInt64LE(8), statSync(import.meta.filename, { bigint: true }).size);
        } finally {
            calls.close(key);
        }
    } finally {
        if (pending) {
            assert.equal(calls.release(slot, turn), 0);
        }
    }
}

export function checkChannels(host, names, claim) {
    const entry = (module, name) => host.functions[names.entry([...module.split("/"), name])];
    descriptors(entry);
    const pair = Buffer.alloc(32);
    const reply = Buffer.alloc(24);
    const close = endpoint => assert.equal(entry("bridge/io", "close")(endpoint, 16n, reply, 24n), 0);
    assert.equal(entry("worker_threads/native", "channelPair")(pair, 32n), 0);
    const left = pair.subarray(0, 16),
        right = pair.subarray(16);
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
        const calls = {
            close,
            take: host.functions[names.take],
            finish: host.functions[names.finish],
            release: host.functions[names.release],
        };
        for (const commit of [true, false]) {
            sendFile(entry, left, close);
            receiveFile(entry, right, calls, claim, commit);
        }
    } finally {
        try {
            close(left);
        } finally {
            close(right);
        }
    }
}
