import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../support/generated-program.mjs";

test("an enclosing product forwards collection policies and matches a key used only by members", () => {
    const code = run(`class Key<T> {
    offset: uint32;
    constructor(at: uint32) { this.offset = at; }
}
class Buffer<T> {
    values: T[];
    constructor() { this.values = []; }
}
function count<T>(items: Buffer<T>): uint32 { return items.values.len(); }
function add<T>(items: mut<Buffer<T>>, value: owned<T>): void {
    items.values.push(move(value));
}
class Shelf<T> {
    items: Buffer<T>;
    constructor() { this.items = new Buffer<T>(); }
    insert(this: mut<Shelf<T>>, value: owned<T>): Key<T> {
        const at = count(this.items);
        add(this.items, move(value));
        return new Key<T>(at);
    }
    contains(key: Key<T>): boolean { return key.offset < count(this.items); }
}
export function main(): void {
    let flags = new Shelf<boolean>();
    let numbers = new Shelf<int32>();
    const first = flags.insert(true);
    const second = numbers.insert(9);
    if (!flags.contains(first) || !numbers.contains(second)) throw new Error("missing");
    if (!flags.items.values[first.offset] || numbers.items.values[second.offset] !== 9) throw new Error("value");
}`);
    assert.equal(code.match(/internal struct Shelf\b/g)?.length, 1);
    assert.match(code, /struct Shelf<T, TItems>/);
    assert.match(code, /Buffer<T, TItems> _items/);
    assert.match(code, /Key<T> Insert\(T value\)/);
    assert.match(code, /bool Contains\(in Key<T> key\)/);
    assert.match(code, /Add<T, TItems>\(/);
});

test("a returned array element crosses scoped helpers and an ordinary struct receiver", () => {
    const code = run(`class First { n: int32; constructor(n: int32) { this.n = n; } }
class Second { n: int32; constructor(n: int32) { this.n = n; } }
class Cells<T> {
    values: T[];
    constructor(value: owned<T>) { this.values = [move(value)]; }
}
function read<T>(cells: Cells<T>, index: uint32): borrow<T, cells> { return cells.values[index]; }
class Store<T> {
    data: Cells<T>;
    constructor(value: owned<T>) { this.data = new Cells<T>(move(value)); }
    at(index: uint32): borrow<T, this> { return read(this.data, index); }
}
export function main(): void {
    const first = new Store<First>(new First(4));
    const second = new Store<Second>(new Second(8));
    if (first.at(0).n + second.at(0).n !== 12) throw new Error("bad read");
    try {
        const missing = first.at(1).n;
        throw new Error("unchecked");
    } catch (error) {
        if (error.message === "unchecked") throw move(error);
    }
}`);
    assert.match(code, /ref readonly T Read<T, TItems>\(\s*scoped in Cells<T, TItems>/);
    assert.match(code, /readonly ref readonly T At\(uint index\)/);
    assert.equal(code.match(/internal struct Store\b/g)?.length, 1);
    assert.doesNotMatch(code, /UnscopedRef/);
});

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

test("a cyclic two-field key uses its source alias without running the constructor again", () => {
    const code = run(`class Ticket<Row> {
    line: uint32;
    column: uint32;
    constructor(line: uint32, column: uint32) {
        this.line = line + 1;
        this.column = column + 2;
    }
    position(): uint32 { return this.line * 10 + this.column; }
}
type Site = Ticket<Node>;
class Link {
    source: Site;
    constructor(site: Site) { this.source = site; }
}
class Node {
    link: Link;
    constructor(site: Site) { this.link = new Link(site); }
}
class Plain {
    source: Site;
    constructor(site: Site) { this.source = site; }
}
export function main(): void {
    const row = new Node(new Ticket<Node>(2, 3));
    const plain = new Plain(row.link.source);
    const other = new Ticket<boolean>(5, 0);
    if (row.link.source.position() !== 35 || plain.source.position() !== 35 || other.position() !== 62)
        throw new Error("reconstructed ticket");
}`);
    assert.match(code, /readonly struct Site\(Ticket<Node> value\)/);
    assert.match(code, /implicit operator Ticket<Node>\(Site item\)/);
    assert.equal(code.match(/private Site _sourceStorage;/g)?.length, 1);
    assert.match(code, /internal Ticket<Node> _source;/);
    assert.doesNotMatch(code, /new Ticket<Node>\(item\./);
});

test("a writable subprojection keeps just that cyclic application concrete", () => {
    const code = run(`class Key<Row> {
    index: uint32;
    constructor(n: uint32) { this.index = n; }
}
class Edge {
    next: Key<Row>;
    constructor() { this.next = new Key<Row>(5); }
}
class Row {
    edge: Edge;
    constructor() { this.edge = new Edge(); }
}
function bump(key: mut<Key<Row>>): void { key.index += 1; }
export function main(): void {
    let row = new Row();
    bump(row.edge.next);
    const first = new Key<boolean>(11);
    const second = new Key<int32>(13);
    if (row.edge.next.index + first.index + second.index !== 30) throw new Error("key address");
}`);
    assert.match(code, /struct Key<T>/);
    assert.doesNotMatch(code, /Key<Row>/);
    assert.match(code, /Bump\(ref row\._edge\._next\)/);
});
