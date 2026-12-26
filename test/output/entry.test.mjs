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

test("an exported view preserves the lifetime of a copied scalar provider", () => {
    const { project, diagnostic } = emit(`
class View { n: borrow<int32, x>; constructor(x: int32) { this.n = x; } }
export function view(x: int32): origins<View, x> { return new View(x); }`);
    assert.equal(diagnostic, null);
    const root = project.files.find(file => file.path === "lib.rs").text;
    assert.match(root, /<'a>\(a0: &'a i32\).*Borrowed<'a,/);
    assert.match(root, /::f\d+\(\*a0\)/);
});

test("a consuming interface method transfers the boxed receiver once", () => {
    const { project, diagnostic } = emit(`
interface Sink { take(this: owned<this>): int32; }
class Item implements Sink {
    take(this: owned<Item>): int32 { return 1; }
}
export function consume(s: owned<Sink>): int32 { return move(s).take(); }
export function run(): int32 { return consume(new Item()); }`);
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path === "tsonic_types.rs").text;
    assert.match(text, /fn call_0\(self: Box<Self>\)/);
    assert.match(text, /::f\d+\(\*self\)/);
});
