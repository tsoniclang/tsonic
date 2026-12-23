import assert from "node:assert/strict";
import { test } from "node:test";
import { current } from "../current.mjs";
import { judge } from "../judge.mjs";
import { variants } from "./transform.mjs";

const groups = Map.groupBy(await variants(), row => row.name.split("/")[0]);
assert.ok(groups.size > 0);
for (const [group, rows] of groups) {
    test(group + " keeps the same meaning after a change of offsets or module order (" + rows.length + ")", async () => {
        const failures = [];
        for (const { name, content } of rows) {
            // Set the exact budget on single sources. One byte less must stop before parsing,
            // even when the source itself contains an error.
            const bytes = content.source === undefined ? null : Buffer.byteLength(content.source);
            const exact = bytes === null ? content : { ...content, limits: { bytes } };
            const { differences } = await judge(current, exact);
            if (differences.length) failures.push(name + " " + differences.join(", "));
            if (bytes === null) continue;
            const short = await judge(current, {
                source: content.source, limits: { bytes: bytes - 1 },
                limited: { dimension: "bytes", used: 0, requested: String(bytes) },
            });
            if (short.differences.length) failures.push(name + " one byte short " + short.differences.join(", "));
        }
        assert.deepEqual(failures, []);
    });
}
