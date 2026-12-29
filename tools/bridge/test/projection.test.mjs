import assert from "node:assert/strict";
import test from "node:test";
import { project } from "../scripts/projection.mjs";

test("service failure and wire declarations use ETS names and preserve string values", () => {
    const files = new Map();
    const archiveKey = 'a"b\\c';
    project(
        files,
        [],
        { names: [] },
        {
            support: "wire",
            supportThread: "any",
            symbols: { take: "take", release: "release" },
            archiveKey,
        },
    );
    const failure = files.get("src/wire/failure.ts");
    assert.ok(failure.includes('attr(native({ fails: true, reenters: false, thread: "any", runtime: "failure.host"'));
    assert.ok(failure.includes('kind: native({ escapes: "no" })'));
    const tickets = files.get("src/wire/tickets.ts");
    assert.ok(tickets.includes("foreign: { archive: " + JSON.stringify(archiveKey) + ', symbol: "take" }'));
    assert.ok(tickets.includes('target: native({ escapes: "no", byteCount: 3, writes: ["contents", "none"] })'));
});
