import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";

test("an infallible async advance still routes close through finally", () => {
    const { project, diagnostic } = emit(`
        async function* rows(): AsyncSequence<int32> {
            try { yield 1; } finally { let done: boolean = true; }
        }
        export async function sum(): Task<int32> {
            let n: int32 = 0;
            try { for await (const x of rows()) n += x; }
            finally { n += 1; }
            return n;
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(row => row.text).join("\n");
    assert.match(code, /\.next\(\)\.await[\s\S]*?if error\.closing/);
    assert.match(code, /items\.give\([\s\S]*?pending/);
});
