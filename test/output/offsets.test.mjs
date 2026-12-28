import assert from "node:assert/strict";
import test from "node:test";
import { emit } from "./source.mjs";
import { application, build, execute, runClient } from "../support/build.mjs";

test("positions keep their sources and order checks even in a local byte count", () => {
    for (const other of ["s", "t"]) {
        const { project, diagnostic } = emit(`
export function size(s: string, t: string): uint32 {
    const a = s.find("{");
    const b = ${other}.find("}");
    if (a !== null && b !== null) return s.slice(a, b).byteCount;
    return 0;
}`);
        assert.equal(diagnostic, null);
        runClient(project, `
use tsonic_runtime::Text;
fn main() {
    let size = |a: &str, b: &str| library::size(&Text::from(a), &Text::from(b));
    assert_eq!(size("{π}", "{π}").unwrap(), 3);
    assert_eq!(size("empty", "}").unwrap(), 0);
    assert!(size("}π{", "}π{").is_err());
    ${other === "s" ? 'assert_eq!(size("{π}", "}").unwrap(), 3);' : 'assert!(size("{π}", "}").is_err());'}
}`);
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
        const method = ["contains", "starts_with", "ends_with"].includes(operation);
        const call = code.split("\n").find(line => line.includes((method ? "." : "::") + operation + "("));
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
    assert.equal(code.match(/\.contains\(/g).length, 3);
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

test("a presence-only search keeps one contains at the original operation", () => {
    const { project, diagnostic } = emit(`
        export function has(s: string, t: string): boolean { return s.find(t) !== null; }
        export function missing(s: string): boolean { const p = s.findLast("😀"); return p === null; }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path.endsWith("/m0.rs")).text;
    assert.equal(body.match(/\.contains\(/g)?.length, 2);
    assert.doesNotMatch(body, /position::find|Position|is_none|NonNull/);
});

test("an explicit start or an observed position keeps the full search", () => {
    const { project, diagnostic } = emit(`
        export function from(s: string, t: string): boolean { return s.find("x", t.end) === null; }
        export function keep(s: string): Position | null { return s.findLast("x"); }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path.endsWith("/m0.rs")).text;
    assert.match(body, /position::find_from/);
    assert.match(body, /position::find_last/);
    assert.doesNotMatch(body, /\.contains\(/);
});

test("UTF-8 offsets keep scalar boundaries and reject positions from unequal text", () => {
    const { project, diagnostic } = emit(`
function boundaries(s: string): boolean {
    const b = s.at8(5);
    const end = s.at8(6);
    return b !== null && end !== null && s.offset8(b) === 5 && s.slice(b) === "b"
        && s.at8(2) === null && s.at8(3) === null && s.at8(4) === null
        && s.at8(7) === null && s.at8(4294967295) === null && end === s.end
        && s.offset8(s.start) === 0 && s.offset8(end) === 6;
}
export function main(): void {
    const s = "a😀b";
    if (!boundaries(s)) throw new Error("boundary");
    try { s.offset8("other".end); } catch (error) { return; }
    throw new Error("foreign position");
}`, true);
    assert.equal(diagnostic, null);
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /position::at8\(/);
    assert.match(text, /position::offset8\(/);
    assert.doesNotMatch(text, /position::(?:at16|offset16)\(/);
    const folder = application(project);
    const result = execute(folder, build(folder, true), []);
    assert.equal(result.status, 0, result.stderr);
});
