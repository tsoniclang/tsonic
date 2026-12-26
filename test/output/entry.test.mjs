import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";

test("integer map updates require the same key and a plain fallback", () => {
    for (const [key, fallback, fused] of [["k", "7", true], ["other", "7", false], ["k", "read()", false]]) {
        const { project, diagnostic } = emit(`
function read(): int32 { return 7; }
export function run(k: int32, other: int32): int32 {
    let m = new Map<int32, int32>();
    m.set(k, (m.get(${key}) ?? ${fallback}) + 2);
    return m.get(k) ?? 0;
}`);
        assert.equal(diagnostic, null);
        const code = project.files.map(file => file.text).join("\n");
        assert.equal(code.includes("map::add_copy"), fused);
    }
});
