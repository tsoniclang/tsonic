import assert from "node:assert/strict";
import { closeSync, fstatSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tags } from "./tags.mjs";

const span = ["buffer", "uint64"];
const register = [...span, ...span, "uint8", ...span];
export const watchEntries = [
    ["bridge/watch", "watchOpen", register],
    ["bridge/watch", "watchPort", [...span, ...span]],
    ["bridge/transfer", "watchPort", [...span, ...span]],
    ["bridge/transfer", "adoptParent", ["int32", "int32", ...span]],
    ["system/context", "adoptParent", ["int32", "int32", ...span]],
    ["bridge/watch", "watchNext", [...span, ...span]],
    ["bridge/watch", "retireWatch", [...span, ...span]],
];

function pending(poll, state, claim) {
    const ticket = Buffer.alloc(24);
    assert.equal(poll(state, 16n, ticket, 24n), 1);
    const event = claim(ticket);
    const tag = tags("bridge/watch", "watchNext");
    if (event.readUInt32LE() === tag.none) {
        assert.equal(event.length, 4);
        return null;
    }
    assert.equal(event.readUInt32LE(), tag.some);
    const end = 12 + Number(event.readBigUInt64LE(4));
    assert.equal(end + 8 + Number(event.readBigUInt64LE(end)), event.length);
    return { kind: event.toString("utf8", 12, end), name: event.toString("utf8", end + 8) };
}

function change(poll, state, claim, path) {
    assert.equal(pending(poll, state, claim), null);
    const name = "watch-ü-猫.txt";
    writeFileSync(join(path, name), "changed", { flag: "wx" });
    const wait = new Int32Array(new SharedArrayBuffer(4));
    for (let attempt = 0; attempt < 100; attempt++) {
        const event = pending(poll, state, claim);
        if (event !== null) {
            assert.deepEqual(event, { kind: "rename", name });
            return;
        }
        Atomics.wait(wait, 0, 0, 10);
    }
    assert.fail("No notification after file creation");
}

function watch(entry, claim, path, descriptor) {
    const poll = entry("bridge/watch", "watchNext");
    const retire = entry("bridge/watch", "retireWatch");
    mkdirSync(path);
    const open = entry("bridge/watch", "watchOpen");
    const bytes = Buffer.from(path),
        name = Buffer.from("folder");
    const result = Buffer.alloc(24, 91),
        reply = Buffer.alloc(24);
    const args = [bytes, BigInt(bytes.length), name, BigInt(name.length), 0, result];
    assert.equal(open(...args, 23n), 3);
    assert.equal(open(...args, 24n), 0);
    const state = result.subarray(0, 16),
        readiness = Buffer.alloc(24);
    try {
        const module = descriptor ? "bridge/transfer" : "bridge/watch";
        assert.equal(entry(module, "watchPort")(state, 16n, readiness, 24n), 0);
        try {
            if (descriptor) {
                fstatSync(readiness.readInt32LE());
                assert.deepEqual(readiness.subarray(4), Buffer.alloc(20));
            }
            change(poll, state, claim, path);
        } finally {
            if (descriptor) {
                closeSync(readiness.readInt32LE());
            } else {
                assert.equal(entry("bridge/io", "close")(readiness, 16n, reply, 24n), 0);
            }
        }
    } finally {
        assert.equal(retire(state, 16n, reply, 24n), 0);
    }
    for (const expired of [poll, retire]) {
        assert.equal(expired(state, 16n, reply, 24n), 2);
        assert.equal(claim(reply).toString("utf8", 16, 21), "EBADF");
    }
}

export function checkWatch(host, names, claim, base) {
    const entry = (module, name) => host.functions[names.entry([...module.split("/"), name])];
    watch(entry, claim, base + "-watch-token", false);
    watch(entry, claim, base + "-watch-number", true);
    const pair = Buffer.alloc(24);
    assert.equal(entry("bridge/rights", "channelPair")(pair, 24n), 0);
    const left = pair.readInt32LE(),
        right = pair.readInt32LE(4);
    try {
        for (const module of ["system/context", "bridge/transfer"]) {
            const reply = Buffer.alloc(24, 11);
            assert.equal(entry(module, "adoptParent")(process.pid, left, reply, 24n), 0);
            assert.equal(reply.readUInt32LE(), tags(module, "adoptParent").none);
            assert.deepEqual(reply.subarray(4), Buffer.alloc(20));
            assert(fstatSync(left).isSocket());
        }
    } finally {
        try {
            closeSync(left);
        } finally {
            closeSync(right);
        }
    }
}
