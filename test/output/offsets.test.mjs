import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";

test("only positions confined to a common immutable source become offsets", () => {
    for (const other of ["s", "t"]) {
        const { project, diagnostic } = emit(`
export function size(s: string, t: string): uint32 {
    const a = s.find("{");
    const b = ${other}.find("}");
    if (a !== null && b !== null) return s.slice(a, b).byteCount;
    return 0;
}`);
        assert.equal(diagnostic, null);
        const code = project.files.map(f => f.text).join("\n");
        assert.equal(code.includes("position::find_offset("), other === "s");
        assert.equal(code.includes("position::offset_byte_count("), other === "s");
    }
});
