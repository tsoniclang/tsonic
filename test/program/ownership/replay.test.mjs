import assert from "node:assert/strict";
import { test } from "node:test";
import { compileClient } from "../build.mjs";

const client = await compileClient("test/program/ownership/replay.tsonic.ts");

test("P2 guards a joined duty by its own flag and clears it at consumption", () => {
    assert.equal(client.joined("valid"), true);
    for (const change of ["always", "other flag", "missing cut", "twice"]) {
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
