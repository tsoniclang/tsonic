import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { runtime, execute } from "../support/build.mjs";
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

test("a separate Rust caller constructs a public record and implements an interface", () => {
    const source = `
export type Row = { grams: uint32 };
export type Label = { grams: uint32 };
export interface Sink { take(this: owned<this>): int32; }
export class Box { n: int32; constructor(n: int32) { this.n = n; } }
export function weigh(value: Row): Label { return {grams: value.grams}; }
export function boxValue(value: Box): int32 { return value.n; }
export function consume(s: owned<Sink>): int32 { return move(s).take(); }`;
    const { project, diagnostic } = emit(source);
    assert.equal(diagnostic, null);
    const dir = mkdtempSync(join(tmpdir(), "rust-public-"));
    function write(name, text) {
        const file = join(dir, name);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, text);
    }
    for (const file of project.files) write("library/" + file.path, file.text);
    const dependency = `tsonic_runtime = { path = ${JSON.stringify(runtime)} }`;
    write("library/Cargo.toml", `[package]
name = "library"
edition = "2024"
version = "0.1.0"
[lib]
path = "lib.rs"
[dependencies]
${dependency}
`);
    write("Cargo.toml", `[package]
name = "public_client"
edition = "2024"
version = "0.1.0"
[dependencies]
library = { path = "library" }
${dependency}
`);
    write("src/main.rs", `
use library::types::{Row, Label, Sink};
use tsonic_runtime::{Owned, Failure};
struct Value(i32);
impl Sink for Value {
    fn call_0(self: Box<Self>) -> Result<i32, Failure> { Ok(self.0) }
    fn end(self: Box<Self>) -> Result<(), Failure> { Ok(()) }
}
fn main() -> std::process::ExitCode {
    tsonic_runtime::start::run(|| {
        let input = Row::new(41);
        let output: Label = library::entry_weigh(&input);
        assert_eq!(*output.get_grams(), 41);
        let sink: Box<dyn Sink> = Box::new(Value(42));
        assert_eq!(library::entry_consume(Owned::new(sink, |s| s.end()))?, 42);
        let _: fn(&library::types::Box) -> i32 = library::entry_boxValue;
        Ok(())
    })
}
`);
    const result = execute(dir, "cargo", ["run", "--quiet", "--offline"]);
    assert.equal(result.status, 0, result.stderr);
});
