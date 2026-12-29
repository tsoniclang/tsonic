import assert from "node:assert/strict";
import { test } from "node:test";
import { compileClient } from "../build.mjs";

const client = await compileClient("test/program/ownership/replay.tsonic.ts");

test("P2 guards a joined duty by its own flag and clears it at consumption", () => {
    assert.equal(client.joined("valid"), true);
    for (const change of ["always", "other flag", "missing cut", "twice", "abandoned"]) {
        assert.equal(client.joined(change), false, change);
    }
});

test("P6 shares forty potentially failing ends and rejects a leaking suffix or resume cycle", { timeout: 2000 }, () => {
    assert.equal(client.tails("valid"), true);
    assert.equal(client.tails("leak"), false);
    assert.equal(client.tails("cycle"), false);
});

test("P6 a detached interval belongs to this call, receiver and descending order", () => {
    assert.equal(client.shortening("valid"), true);
    for (const change of ["bounds", "order", "source", "whole", "missing"]) {
        assert.equal(client.shortening(change), false, change);
    }
});

test("P2 only a live test on this owner and this arm excuses the omitted end", () => {
    assert.equal(client.tested("valid"), true);
    for (const change of ["old version", "other subject", "swapped arm"]) {
        assert.equal(client.tested(change), false, change);
    }
});

test("P2 a failing constructor ends exactly its initialized fields", () => {
    assert.equal(client.partial("valid"), true);
    for (const change of ["missing", "wrong field", "whole", "twice"]) {
        assert.equal(client.partial(change), false, change);
    }
});

test("P6 each selected field, including a failing end, advances one round", () => {
    assert.equal(client.rounds("valid"), true);
    for (const change of ["left out", "twice", "wrong clear", "wrong field", "short failure"]) {
        assert.equal(client.rounds(change), false, change);
    }
});

test("P2 a replacement keeps field presence through either outcome of the old end", () => {
    assert.equal(client.replacement("valid"), true);
    for (const change of ["early clear", "missing fill", "missing end"]) {
        assert.equal(client.replacement(change), false, change);
    }
});
