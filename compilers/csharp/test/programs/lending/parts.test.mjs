import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("a nested constructor ends only the parts that have an end", () => {
    const code = run(`class Part { names: string[]; constructor(names: owned<string[]>) { this.names = move(names); } }
class Use { part: Part; at: uint32; constructor(part: owned<Part>, at: uint32) { this.part = move(part); this.at = at; } }
class Made { part: Part; use: Use | null; constructor(part: owned<Part>, use: owned<Use | null>) { this.part = move(part); this.use = move(use); } }
class Plain { part: Part; use: Use; constructor(part: owned<Part>, use: owned<Use>) { this.part = move(part); this.use = move(use); } }
function partOf(n: uint32): Part { if (n > 50) { throw new Error("part"); } return new Part([\`p\${n}\`]); }
function point(n: uint32): uint32 { if (n > 40) { throw new Error("point"); } return n + 1; }
function plain(a: uint32, b: uint32): Plain { return new Plain(partOf(a), new Use(partOf(b), point(b))); }
function optional(a: uint32, b: uint32): Made { return new Made(partOf(a), new Use(partOf(b), point(b))); }
function named(a: uint32, b: uint32): Made { const m = new Made(partOf(a), new Use(partOf(b), point(b))); return move(m); }
export function main(): void {
    if (plain(1, 2).part.names[0] !== "p1" || optional(1, 2).part.names[0] !== "p1" || named(1, 2).part.names[0] !== "p1") { throw new Error("x"); }
}
`);
    assert.doesNotMatch(code.slice(code.indexOf("Plain("), code.indexOf("static void Main")), /\bcatch\b/);
});

test("each branch builds its result from parts that can fail", () => {
    run(`// Each branch builds its own result from owned parts, and each part can fail.
class Part { names: string[]; constructor(names: owned<string[]>) { this.names = move(names); } }
class One { readonly n: uint32; constructor(n: uint32) { this.n = n; } }
class Two { readonly a: uint32; readonly b: uint32; constructor(a: uint32, b: uint32) { this.a = a; this.b = b; } }
class Three { readonly names: string[]; constructor(names: owned<string[]>) { this.names = move(names); } }
class Use { part: Part; at: uint32; constructor(part: owned<Part>, at: uint32) { this.part = move(part); this.at = at; } }
class Made { part: Part; use: Use | null; at: uint32 | null; constructor(part: owned<Part>, use: owned<Use | null>, at: uint32 | null) { this.part = move(part); this.use = move(use); this.at = at; } }
function partOf(n: uint32): Part { if (n > 50) { throw new Error("part"); } return new Part([\`p\${n}\`]); }
function point(n: uint32): uint32 { if (n > 40) { throw new Error("point"); } return n + 1; }
function make(kind: One | Two | Three, base: uint32, at: uint32 | null): Made {
    const acquire = at === null ? null : point(at);
    if (is<Two>(kind)) { return new Made(partOf(base), new Use(partOf(kind.a), point(kind.b)), acquire); }
    if (is<Three>(kind)) {
        let names: string[] = [];
        for (let i: uint32 = 0; i < kind.names.len(); i += 1) { names.push(kind.names[i]); }
        return new Made(partOf(base), new Use(new Part(move(names)), point(base)), acquire);
    }
    return new Made(partOf(base), null, acquire);
}
function borrowed(m: Made): borrow<Use | null> { return m.use; }
function fails(kind: One | Two | Three, base: uint32): boolean { try { const m = make(kind, base, null); return m.part.names.len() === 0; } catch (error) { return true; } }
export function main(): void {
    const two = make(new Two(3, 4), 1, 7); const use = borrowed(two);
    if (use === null || use.at !== 5 || (two.at ?? 0) !== 8) { throw new Error("two"); }
    if (make(new Three(["x", "y"]), 1, null).part.names[0] !== "p1" || make(new One(1), 2, null).use !== null) { throw new Error("three"); }
    if (!fails(new Two(60, 1), 1) || !fails(new Two(1, 41), 1) || !fails(new Three(["a"]), 45) || fails(new One(1), 1)) { throw new Error("fails"); }
}
`);
});
