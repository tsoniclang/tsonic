import assert from "node:assert/strict";
import test from "node:test";
import { emitText as emit } from "./source.mjs";
import { application, build, execute, runClient } from "../support/build.mjs";

// libs/test/contracts/library-classes/text owns the scalar and search algorithms.
// Cross the generated public boundary with a borrowed source and check that a
// local use of the resulting extent cannot discard either position's origin.
test("a byte count through generated Rust preserves both text owners and the order check", () => {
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
    assert.match(code, /use tsonic_runtime::(?:\{[^}]*\bText\b[^}]*\}|Text);/);
    assert.equal(signature?.match(/&\s*Text/g)?.length, 2, code);
    runClient(
        project,
        `
use tsonic_runtime::Text;
fn main() {
    let size = |a: &str, b: &str, local| library::size(&Text::from(a), &Text::from(b), local);
    for local in [false, true] {
        assert_eq!(size("{π}", "{π}", local).unwrap(), 3);
        assert_eq!(size("empty", "}", local).unwrap(), 0);
        assert!(size("}π{", "}π{", local).is_err());
    }
    assert_eq!(size("{π}", "}", true).unwrap(), 3);
    assert!(size("{π}", "}", false).is_err());
}`,
    );
});

test("a generated position and a slice retain a local source after its frame ends", () => {
    const { project, diagnostic } = emit(
        `
import { Position, end, find, findLast, slice, start } from "common:text";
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
    const q = p.next();
    const face = p.code();
    if (face === null || face !== 128512 || part !== "😀b") throw new Error("retired source");
    if (q === null) throw new Error("no next position");
    const letter = q.code();
    if (letter === null || letter !== 98) throw new Error("wrong next position");
    const r = q.previous();
    if (r === null || r.compare(p) !== 0) throw new Error("lost position");
    try { part.offset8(p); } catch (error) { return; }
    throw new Error("wrong owner");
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
