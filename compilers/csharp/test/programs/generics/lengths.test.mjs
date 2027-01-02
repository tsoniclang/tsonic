import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("a list of four elements behind a parameter needs no argument for its storage", () => {
    const code = run(`import { Copy } from "lang:capabilities";
class Node { name: string; constructor(name: string) { this.name = name; } }
class Small<T> {
    rows: T[4];
    constructor(rows: owned<T[4]>) { this.rows = move(rows); }
    at(i: uint32): borrow<T> { return this.rows[i]; }
    set(this: mut<Small<T>>, i: uint32, value: owned<T>): void { this.rows[i] = move(value); }
}
function four<T extends Copy>(value: T): Small<T> { return new Small<T>([value, value, value, value]); }
export function main(): void {
    let numbers = four<int32>(7);
    numbers.set(2, 9);
    if (numbers.at(2) !== 9 || numbers.at(3) !== 7) { throw new Error("numbers"); }
    let texts = new Small<string>(["a", "b", "c", "d"]);
    texts.set(0, "z");
    if (texts.at(0) !== "z" || texts.at(3) !== "d") { throw new Error("texts"); }
    let nodes = new Small<Node>([new Node("a"), new Node("b"), new Node("c"), new Node("d")]);
    nodes.set(1, new Node("x"));
    if (nodes.at(1).name !== "x" || nodes.at(2).name !== "c") { throw new Error("nodes"); }
}`);
    assert.match(code, /struct Small<T>/);
});

test("a class reads its number from the type of its list", () => {
    const code = run(`import { type comptime } from "lang:comptime";
import { Copy } from "lang:capabilities";
function half<N extends comptime<uint32>>(): uint32 { return N / 2; }
function forward<N extends comptime<uint32>>(): uint32 { return half<N>() + 1; }
class Grid<T, N extends comptime<uint32>> {
    rows: T[N];
    constructor(rows: owned<T[N]>) { this.rows = move(rows); }
    count(): uint32 { return N; }
    middle(): uint32 { return forward<N>(); }
    at(i: uint32): borrow<T> { return this.rows[i]; }
}
class Bytes<N extends comptime<uint32>> {
    data: uint32[N];
    constructor(data: owned<uint32[N]>) { this.data = move(data); }
    sum(): uint32 { let all: uint32 = 0; for (let i: uint32 = 0; i < N; i += 1) { all += this.data[i]; } return all; }
}
export function main(): void {
    const a = new Grid<int32, 4>([1, 2, 3, 4]);
    const b = new Grid<string, 2>(["a", "b"]);
    if (a.count() !== 4 || a.middle() !== 3 || a.at(3) !== 4) { throw new Error("a"); }
    if (b.count() !== 2 || b.middle() !== 2 || b.at(1) !== "b") { throw new Error("b"); }
    if (new Bytes<3>([1, 2, 3]).sum() !== 6) { throw new Error("c"); }
}`);
    assert.match(code, /struct Grid<T, TRows>/);
    assert.match(code, /struct Bytes<TData>/);
});

test("a class that gives its number to another type keeps it", () => {
    const code = run(`import { type comptime } from "lang:comptime";
class Box<N extends comptime<uint32>> { value: uint32; constructor(value: uint32) { this.value = value; } }
function touch<N extends comptime<uint32>>(one: mut<Box<N>>, other: Box<N>): void { one.value += other.value + N; }
class Grid<T, N extends comptime<uint32>> {
    rows: T[N];
    box: Box<N>;
    constructor(rows: owned<T[N]>, box: owned<Box<N>>) { this.rows = move(rows); this.box = move(box); }
}
export function main(): void {
    let grid = new Grid<int32, 3>([1, 2, 3], new Box<3>(5));
    const other = new Box<3>(10);
    touch<3>(grid.box, other);
    if (grid.box.value !== 18 || grid.rows[2] !== 3) { throw new Error("box"); }
}`);
    assert.match(code, /struct Grid<T, N, TRows>/);
});

test("lists of lists stay small in their owner, and a large element changes no form", () => {
    const code =
        run(`class Row { items: uint32[256]; constructor(items: owned<uint32[256]>) { this.items = move(items); } }
class Page { rows: Row[256]; constructor(rows: owned<Row[256]>) { this.rows = move(rows); } }
class Small<T> {
    rows: T[3];
    constructor(rows: owned<T[3]>) { this.rows = move(rows); }
    at(i: uint32): borrow<T> { return this.rows[i]; }
    set(this: mut<Small<T>>, i: uint32, value: owned<T>): void { this.rows[i] = move(value); }
}
class Large { a: uint64[200]; name: string; constructor(name: string) { this.a = new uint64[200](); this.a[199] = 7; this.name = name; } }
function row(value: uint32): Row { let items = new uint32[256](); items[0] = value; items[255] = value; return new Row(move(items)); }
export function main(): void {
    let small = new Small<uint8>([1, 2, 3]);
    small.set(1, 9);
    if (small.at(1) !== 9) { throw new Error("small"); }
    let large = new Small<Large>([new Large("a"), new Large("b"), new Large("c")]);
    large.set(2, new Large("z"));
    if (large.at(2).name !== "z" || large.at(0).a[199] !== 7 || large.at(1).name !== "b") { throw new Error("large"); }
    let rows = new Small<Row>([row(1), row(2), row(3)]);
    rows.set(0, row(8));
    if (rows.at(0).items[255] !== 8 || rows.at(1).items[0] !== 2) { throw new Error("rows"); }
}`);
    assert.match(code, /struct Small<T>/);
    assert.match(code, /internal ListBlock<Row> _rows;/);
});

test("a list and a union that a function only reads add no argument", () => {
    const code = run(`import { type comptime } from "lang:comptime";
class One<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
class Bad { code: uint32; constructor(code: uint32) { this.code = code; } }
type Pair<A, B> = One<A> | One<B> | Bad;
function at<N extends comptime<uint32>>(rows: int32[N], i: uint32): int32 { return i < N ? rows[i] : 0; }
function sum<N extends comptime<uint32>>(rows: int32[N]): int32 { let all: int32 = 0; for (let i: uint32 = 0; i < N; i += 1) { all += at<N>(rows, i); } return all; }
function each<T, N extends comptime<uint32>>(rows: T[N], see: (item: T) => uint32): uint32 { let all: uint32 = 0; for (const row of rows) { all += see(row); } return all; }
function code<A, B>(x: Pair<A, B>): uint32 { return is<Bad>(x) ? x.code : 0; }
function first<A, B>(x: Pair<A, B>): boolean { return is<One<A>>(x); }
function twice<A, B>(x: Pair<A, B>): uint32 { return code<A, B>(x) + code<A, B>(x); }
export function main(): void {
    if (at<3>([1, 2, 3], 1) !== 2 || at<2>([4, 5], 7) !== 0) { throw new Error("at"); }
    if (sum<4>([1, 2, 3, 4]) !== 10) { throw new Error("sum"); }
    const words: string[2] = ["ab", "cde"];
    if (each<string, 2>(words, (item) => item.byteCount()) !== 5) { throw new Error("each"); }
    if (code<int32, string>(new Bad(4)) !== 4 || twice<boolean, string>(new Bad(3)) !== 6) { throw new Error("code"); }
    if (!first<int32, string>(new One<int32>(1)) || first<int32, string>(new One<string>("a"))) { throw new Error("first"); }
    if (!first<string, int32>(new One<string>("a"))) { throw new Error("other"); }
}`);
    assert.match(code, /int At\(ReadOnlySpan<int> rows, uint i\)/);
    assert.match(code, /uint Code<A, B>\(UnionLoan x\)/);
});

test("a class holds a union whose struct only the caller knows", () => {
    const code = run(`class One<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
class Bad { code: uint32; constructor(code: uint32) { this.code = code; } }
type Pair<A, B> = One<A> | One<B> | Bad;
type Small<A> = One<A> | Bad;
class Holder<A, B> {
    item: Pair<A, B>;
    constructor(item: owned<Pair<A, B>>) { this.item = move(item); }
    put(this: mut<Holder<A, B>>, item: owned<Pair<A, B>>): void { this.item = move(item); }
    fail(this: mut<Holder<A, B>>, code: uint32): void { this.item = new Bad(code); }
    small(this: mut<Holder<A, B>>, item: owned<Small<A>>): void { this.item = move(item); }
    code(): uint32 { return is<Bad>(this.item) ? this.item.code : 0; }
    isFirst(): boolean { return is<One<A>>(this.item); }
}
export function main(): void {
    let a = new Holder<int32, string>(new One<int32>(4));
    if (!a.isFirst() || a.code() !== 0) { throw new Error("a"); }
    a.put(new One<string>("x"));
    if (a.isFirst()) { throw new Error("put"); }
    a.fail(9);
    if (a.code() !== 9) { throw new Error("fail"); }
    a.small(new One<int32>(1));
    if (!a.isFirst()) { throw new Error("small"); }
    let b = new Holder<string, string>(new One<string>("s"));
    if (!b.isFirst() || b.code() !== 0) { throw new Error("same"); }
    b.small(new Bad(2));
    if (b.code() !== 2) { throw new Error("same bad"); }
}`);
    assert.match(code, /struct Holder<A, B, TItem>/);
});
