import assert from "node:assert/strict";
import test from "node:test";
import { emitText as emit } from "./source.mjs";
import { application, build, execute, runClient } from "../support/build.mjs";

// libs/test/contracts/library-classes/text owns the scalar and search algorithms.
// Cross the generated public boundary with a borrowed source and check that a
// local use of the resulting extent checks both offsets and their order.
test("a byte count through generated Rust validates both boundaries and the order", () => {
    const { project, diagnostic } = emit(`
export function size(s: string, t: string, local: boolean): uint32 {
    const a = s.find("{");
    const b = local ? s.find("}") : t.find("}");
    if (a !== null && b !== null) return s.slice(a, b).byteCount();
    return 0;
}`);
    assert.equal(diagnostic, null);
    const code = project.files.map(file => file.text).join("\n");
    const signature = code.match(/pub fn size\([^)]+\)/)?.[0];
    assert.doesNotMatch(signature, /String|tsonic_runtime/);
    assert.equal(signature?.match(/&\s*str/g)?.length, 2, code);
    runClient(
        project,
        `
fn main() {
    let size = |a: &str, b: &str, local| library::size(a, b, local);
    for local in [false, true] {
        assert_eq!(size("{π}", "{π}", local).unwrap(), 3);
        assert_eq!(size("empty", "}", local).unwrap(), 0);
        assert!(size("}π{", "}π{", local).is_err());
    }
    assert_eq!(size("{π}", "}", true).unwrap(), 3);
    assert_eq!(size("{π}", "}", false).unwrap(), 0);
    assert!(size("{π}", "ab}", false).is_err());
    assert!(size("{π}", "abcde}", false).is_err());
}`,
    );
});

test("an offset survives its source and is checked against the new receiver", () => {
    const { project, diagnostic } = emit(
        `
import { Position, code, next, previous, end, find, findLast, offset8, slice, start } from "common:text";
function keep(prefix: string): Position {
    const s = prefix + "😀b";
    const p = s.find("😀", s.start());
    if (p === null) throw new Error("missing");
    return p;
}
function tail(prefix: string): string {
    const s = prefix + "😀b";
    const p = s.findLast("😀");
    if (p === null) throw new Error("missing");
    return s.slice(p, s.end());
}
export function main(): void {
    const p = keep("π");
    const part = tail("λ");
    const text = "θ😀b";
    const q = text.next(p);
    const face = text.code(p);
    if (face === null || face !== 128512 || part !== "😀b") throw new Error("retired source");
    if (q === null) throw new Error("no next position");
    const letter = text.code(q);
    if (letter === null || letter !== 98) throw new Error("wrong next position");
    const r = text.previous(q);
    if (r === null || r.compare(p) !== 0) throw new Error("lost position");
    try { part.offset8(p); } catch (error) { return; }
    throw new Error("accepted an interior byte");
}`,
        true,
    );
    assert.equal(diagnostic, null);
    const folder = application(project);
    const result = execute(folder, build(folder, true), []);
    assert.equal(result.status, 0, result.stderr);
});

test("an integer template formats the entire unsigned input at a Rust call", () => {
    const { project, diagnostic } = emit(`
import { uint128 } from "lang:numbers";
export function show(value: uint128): string { return \`\${value}\`; }`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
fn main() {
    assert_eq!(library::show(u128::MAX).as_str(), "340282366920938463463374607431768211455");
    assert_eq!(library::show(1_u128 << 127).as_str(), "170141183460469231731687303715884105728");
}`,
    );
});
