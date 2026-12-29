import assert from "node:assert/strict";
import test from "node:test";
import { project } from "../scripts/projection.mjs";

test("service readers import failure operations and preserve archive names", () => {
    const files = new Map();
    const archiveKey = 'a"b\\c';
    project(
        files,
        [],
        { lastKind: 22 },
        {
            support: "wire",
            supportThread: "any",
            symbols: { take: "take", release: "release" },
            archiveKey,
        },
    );
    const failure = files.get("src/wire/failure.ts");
    assert.equal(failure, 'export { raise, damaged as stop } from "platform:diagnostics";\n');
    const tickets = files.get("src/wire/tickets.ts");
    assert.ok(tickets.includes("foreign: { archive: " + JSON.stringify(archiveKey) + ', symbol: "take" }'));
    assert.ok(tickets.includes('target: native({ escapes: "no", byteCount: 3, writes: ["contents", "none"] })'));
});
