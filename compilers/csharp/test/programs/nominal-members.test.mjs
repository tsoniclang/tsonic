import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../support/generated-program.mjs";

test("a borrowed inline field keeps an explicit receiver in a single generic extension", () => {
    const code = run(`class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
class Token<T> {
    mark: Mark;
    constructor(n: int32) { this.mark = new Mark(n); }
    read(): borrow<Mark, this> { return this.mark; }
}
export function main(): void {
    const a = new Token<int32>(1);
    const b = new Token<boolean>(2);
    if (a.read().n + b.read().n !== 3) throw new Error("mark");
}`);
    assert.equal(code.match(/static ref readonly Mark Read<T>\(this in Token<T> @?\w+\)/g)?.length, 1);
    assert.match(code, /a\.Read\(\)/);
    assert.match(code, /b\.Read\(\)/);
    assert.doesNotMatch(code, /UnscopedRef/);
});

test("a method colliding with its final generic declaration leaves authored siblings intact", () => {
    const code = run(`class Sample<T> {
    n: int32;
    constructor(n: int32) { this.n = n; }
    sample(): int32 { return this.n; }
    sampleFunc(): int32 { return this.n + 1; }
}
export function main(): void {
    const x = new Sample<int32>(5);
    const y = new Sample<boolean>(7);
    if (x.sample() + y.sample() + x.sampleFunc() !== 18) throw new Error("name");
}`);
    assert.match(code, /struct Sample<T>/);
    assert.match(code, /int SampleFunc\(\)/);
    assert.match(code, /int SampleFunc_2\(\)/);
});

test("a fixed phantom argument omitted from the generic declaration creates no CLR loading edge", () => {
    const code = run(`class Stamp<Row, T> {
    value: origins<T, item>;
    constructor(item: owned<T>) { this.value = move(item); }
}
class Row {
    tag: Stamp<Row, uint32>;
    constructor() { this.tag = new Stamp<Row, uint32>(23); }
}
export function main(): void {
    const row = new Row();
    const other = new Stamp<Row, boolean>(true);
    if (row.tag.value !== 23 || !other.value) throw new Error("phantom");
}`);
    assert.match(code, /struct Stamp<T2>/);
    assert.match(code, /Stamp<uint> _tag;/);
    assert.match(code, /new Stamp<bool>\(true\)/);
    assert.doesNotMatch(code, /Stamp<Row,/);
});
