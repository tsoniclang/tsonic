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

test("the constant needle alone becomes a character, including an astral scalar", () => {
    const { project, diagnostic } = emit(`
        export function read(s: string): boolean {
            return s.contains("😀") && s.startsWith("😀") && s.endsWith("😀")
                && s.find("😀") !== null && s.findLast("😀") !== null
                && s.find("😀", s.start) !== null && s.start.after("😀") !== null
                && s.split("😀").count > 0 && s.replaceAll("😀", "!").isEmpty;
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    for (const operation of ["contains", "starts_with", "ends_with", "find", "find_last", "find_from", "after", "split", "replace_all"]) {
        const call = code.split("\n").find(line => line.includes("::" + operation + "("));
        assert.ok(call?.includes("'\\u{1f600}'"), operation + " " + call);
    }
    assert.doesNotMatch(code, /'\\u\{21\}'/);
});

test("empty, combining and unknown needles keep text semantics", () => {
    const { project, diagnostic } = emit(`
        export function test(s: string, other: string): boolean {
            return s.contains("") && s.contains("é") && s.contains(other);
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/words::contains\(/g).length, 3);
    assert.doesNotMatch(code, /'\\u\{/);
});

test("a named loan stays a text and character literals use Unicode escapes", () => {
    const { project, diagnostic } = emit(`
        export function read(s: string): boolean {
            const local = "λ";
            return s.contains(local) && s.startsWith("'") && s.endsWith("😀");
        }
    `);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    assert.doesNotMatch(code, /'\\u\{3bb\}'/);
    for (const escape of ["27", "1f600"]) assert.ok(code.includes("'\\u{" + escape + "}'"), escape);
});
