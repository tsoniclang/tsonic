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
    assert.match(code, /struct Stamp<T, TItems>/);
    assert.match(code, /Stamp<uint, PlainItems<uint>> _tag;/);
    assert.match(code, /new Stamp<bool, PlainItems<bool>>\(true\)/);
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
    constructor(site: owned<Site>) { this.source = move(site); }
}
class Node {
    link: Link;
    constructor(site: owned<Site>) { this.link = new Link(move(site)); }
}
class Plain {
    source: Site;
    constructor(site: owned<Site>) { this.source = move(site); }
}
export function main(): void {
    const row = new Node(new Ticket<Node>(2, 3));
    const plain = new Plain(new Ticket<Node>(2, 3));
    const other = new Ticket<boolean>(5, 0);
    if (row.link.source.position() !== 35 || plain.source.position() !== 35 || other.position() !== 62)
        throw new Error("reconstructed ticket");
}`);
    // Nothing of Row is stored, and a written parameter would make .NET load Node in a cycle. The name is the class, not the alias.
    assert.equal(code.match(/struct Ticket\b/g)?.length, 1);
    assert.equal(code.match(/internal Ticket _source;/g)?.length, 2);
    assert.doesNotMatch(code, /struct Site\b|Ticket</);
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
    assert.match(code, /struct Key\s/);
    assert.doesNotMatch(code, /Key</);
    assert.match(code, /Bump\(ref row\._edge\._next\)/);
});

test("a constructor keeps the selected whole or narrower read for each application", () => {
    const code = run(`class Pair { a:uint64; b:uint64; constructor(){ this.a=3; this.b=4; } }
class More { pair:Pair; c:uint8; constructor(){ this.pair=new Pair(); this.c=5; } }
type Target = Pair | More | null;
class Seen<T> {
    value:origins<T, item>;
    small:boolean;
    constructor(item:owned<T>, part:Target) {
        this.value=move(item);
        this.small=is<Pair>(part);
    }
}
function inspect(item:More|null):boolean { return new Seen<int32>(1,item).small; }
export function main():void {
    const item:Target = new Pair();
    const result = new Seen<boolean>(true,item);
    if (!result.small || inspect(new More()) || inspect(null)) throw new Error("form");
}`);
    assert.match(code, /in Target part/);
    // One class has one constructor, so each application gives the declared union.
    assert.doesNotMatch(code, /UnionLoan part/);
});

test("a protected group of calls before continue keeps the loop increment in scope", () => {
    run(`function check(n:int32):void { if (n<0) throw new Error("negative"); }
function count(n:int32):int32 {
    let total:int32=0;
    let values:int32[]=[];
    for(let i:int32=0;i<n;i+=1) {
        check(i);
        check(n);
        if (i===1) continue;
        values.push(i);
        total+=i;
    }
    return total;
}
export function main():void { if(count(4)!==5) throw new Error("sum"); }`);
});

test("an imported physical storage declaration has no source import alias", () => {
    const code = run(
        `import { Row } from "./model/row.js";
import { Key as Reference } from "./identity/key.js";
export function main(): void {
    const row = new Row(7);
    const other = new Reference<boolean>(5);
    if (row.edge.next.index + other.index !== 12) throw new Error("imported key");
}`,
        false,
        undefined,
        {
            "identity/key.ts": `export class Key<T> {
    index: int32;
    constructor(n: int32) { this.index = n; }
}`,
            "model/row.ts": `import { Edge } from "../graph/edge.js";
export class Row {
    edge: Edge;
    constructor(n: int32) { this.edge = new Edge(n); }
}`,
            "graph/edge.ts": `import type { Row } from "../model/row.js";
import { Key as Reference } from "../identity/key.js";
export class Edge {
    next: Reference<Row>;
    constructor(n: int32) { this.next = new Reference<Row>(n); }
}`,
        },
    );
    assert.equal(code.match(/struct Key\b/g)?.length, 1);
    assert.match(code, /internal (?:[\w.:]+\.)?(?:Key|Reference) _next;/);
});

test("a narrowed converted arm is a value on both sides of its second read", () => {
    const code = run(`class Key<T> {
    position: int32;
    constructor(n: int32) { this.position = n; }
}
class Entry {
    key: Key<Entry> | null;
    constructor(n: int32) { this.key = n > 0 ? new Key<Entry>(n) : null; }
}
function twice(key: Key<Entry> | null): int32 {
    if (key === null) return -1;
    return key.position + key.position;
}
export function main(): void {
    const first = new Entry(9);
    const end = new Entry(0);
    const other = new Key<boolean>(7);
    if (twice(first.key) + twice(end.key) + other.position !== 24) throw new Error("narrowed key");
}`);
    assert.match(code, /internal Maybe<Key> _key;/);
    assert.doesNotMatch(code, /ref readonly Key<Entry> \w+ = ref \w+\.Data\./);
});

test("a generic member forwards its owned element policy to the helper that takes the element", () => {
    const code = run(`import { drop } from "lang:classes";
class First {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop close(this: mut<First>): void { this.n = 0; }
}
class Second {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop close(this: mut<Second>): void { this.n = 0; }
}
class Rows<T> {
    data: T[];
    constructor() { this.data = []; }
}
function put<T>(rows: mut<Rows<T>>, value: owned<T>): void { rows.data.push(move(value)); }
class Table<T> {
    rows: Rows<T>;
    constructor() { this.rows = new Rows<T>(); }
    add(this: mut<Table<T>>, value: owned<T>): void { put(this.rows, move(value)); }
}
export function main(): void {
    let left = new Table<First>();
    let right = new Table<Second>();
    left.add(new First(5));
    right.add(new Second(8));
    if (left.rows.data[0].n + right.rows.data[0].n !== 13) throw new Error("elements");
}`);
    assert.match(code, /Put<T, TItems>\(/);
    assert.match(code, /where TItems : struct, Items<T>/);
    assert.doesNotMatch(code, /Put(?:First|Second)\(ref rows, Take\(ref value\)\)/);
});

test("type function parameters preserve different nominal heads and captured arguments", async () => {
    const { readCases } = await import(new URL("../test/cases/read.mjs", import.meta.resolve("@tsonic/host/build")));
    const cases = [
        "generics/arguments/calls:different-nominal-heads",
        "generics/constructors/abstraction:same-owner-first",
    ];
    const rows = await readCases(cases);
    assert.equal(rows.length, cases.length);
    for (const { name, content } of rows) {
        const expected = name === cases[0] ? 121 : 7;
        run(
            (name === cases[0] ? 'import { typefn } from "lang:comptime";\n' : "") +
                content.source +
                `\nexport function main(): void {
    if (run() !== ${expected}) { throw new Error("type function result"); }
}`,
        );
    }
});

test("native strings keep their identity in a generic field, scalar traversal and a failed replacement", () => {
    const code = run(`class Pocket<T> {
    value: T;
    constructor(value: owned<T>) { this.value = move(value); }
}
function suffix(fail: boolean): string {
    if (fail) throw new Error("suffix");
    return "🌙";
}
function extend(value: owned<string>, fail: boolean): string {
    const saved = value;
    try { value += suffix(fail); }
    catch { if (value !== saved) throw new Error("partial"); }
    if (saved !== "x") throw new Error("alias");
    return value;
}
export function main(): void {
    const word = new Pocket<string>(extend("x", false));
    const check = new Pocket<int32>(2);
    let n: int32 = 0;
    for (const c of word.value) { if (c.code !== 0) n += 1; }
    if (n !== check.value || word.value !== "x🌙" || extend("x", true) !== "x") throw new Error("result");
}`);
    assert.match(code, /Pocket<string, PlainItems<string>>/);
    assert.match(code, /string Extend\(string value, bool fail\)/);
    assert.match(code, /string\.Concat\(/);
    assert.match(code, /StringScalars\.TryNextScalar\(/);
    assert.doesNotMatch(code, /\bText\b|StringBuilder|StringFormat\./);
});

test("native nullable fields preserve empty text and zero across calls, widening and pop", () => {
    const code = run(`type Pair = { label: string | null; count: int32 | null };
function pair(label: string | null, count: int32 | null): Pair { return { label, count }; }
function widen(text: string | null): string | int32 | null { return text; }
function textOf(value: string | int32 | null): string | null {
    if (is<int32>(value)) return null;
    return value;
}
export function main(): void {
    let parts: string[] = [""];
    const ready = pair(parts.pop(), 0);
    const empty = pair(parts.pop(), null);
    if ((ready.label ?? "bad") !== "" || (ready.count ?? 1) !== 0) throw new Error("present");
    if (empty.label !== null || empty.count !== null) throw new Error("absent");
    if ((textOf(widen(ready.label)) ?? "bad") !== "" || textOf(widen(empty.label)) !== null) throw new Error("conversion");
}`);
    assert.match(code, /string\? _?[Ll]abel\b/);
    assert.match(code, /int\? _?[Cc]ount\b/);
    assert.doesNotMatch(code, /struct Optional(?:String|Int32)\b/);
});

test("native optional updates read the payload and write back to the original place", () => {
    const code = run(`type Row = { count: uint32 | null };
function update(value: uint32 | null): uint32 | null {
    let current = value;
    if (current !== null) current += 1;
    return current;
}
export function main(): void {
    let row: Row = { count: 0 };
    if (row.count !== null) row.count += 3;
    if ((row.count ?? 0) !== 3 || (update(0) ?? 0) !== 1 || update(null) !== null) {
        throw new Error("nullable update");
    }
}`);
    assert.match(code, /uint\?/);
    assert.doesNotMatch(code, /= ref [^;]*\.GetValueOrDefault\(\)/);
});

test("nullable CLR handles preserve identity and nullable structs preserve value copies", () => {
    const code = run(`import { StringBuilder } from "System.Text";
import { SpinWait } from "System.Threading";
function choose(builder: StringBuilder, present: boolean): StringBuilder | null {
    if (present) return builder;
    return null;
}
function state(present: boolean): SpinWait | null {
    if (present) return new SpinWait();
    return null;
}
export function main(): void {
    const builder = new StringBuilder();
    const other = new StringBuilder();
    const saved = choose(builder, true);
    if (saved === null || saved !== builder || saved === other || choose(builder, false) !== null) {
        throw new Error("reference identity");
    }
    saved.Append("ok");
    if (builder.ToString() !== "ok") throw new Error("alias");
    const optional = state(true);
    if (optional === null || state(false) !== null) throw new Error("optional struct");
    let value = optional;
    let copy = value;
    copy.SpinOnce();
    if (value.Count() !== 0 || copy.Count() !== 1) throw new Error("struct copy");
}`);
    assert.match(code, /object\? Choose\(/);
    assert.match(code, /SpinWait\? State\(/);
    assert.match(code, /ref global::@System\.@Threading\.@SpinWait a0/);
    assert.match(code, /a0\.@SpinOnce\(\)/);
    assert.doesNotMatch(code, /Managed\.Required\(new global::@System\.@Threading\.@SpinWait\(/);
    assert.doesNotMatch(code, /struct (?:Managed|OptionalStringBuilder|OptionalSpinWait)\b/);
});

test("CLR base arms use named factories and keep the selected reference or string", () => {
    const code = run(`import { StringBuilder } from "System.Text";
function choose(builder: StringBuilder, text: boolean): StringBuilder | string {
    if (text) return "plain";
    return builder;
}
function read(input: StringBuilder | string): string {
    if (is<string>(input)) return input;
    return input.ToString();
}
export function main(): void {
    const builder = new StringBuilder();
    builder.Append("built");
    if (read(choose(builder, false)) !== "built" || read(choose(builder, true)) !== "plain") {
        throw new Error("arm");
    }
}`);
    assert.match(code, /internal static \w+ From\w+\((?:in )?object value\)/);
    assert.doesNotMatch(code, /implicit operator \w+\((?:in )?object value\)/);
    assert.doesNotMatch(code, /struct \w+ : global::System\.Runtime\.CompilerServices\.IUnion/);
});

test("CLR base arms preserve text with an imported System.ValueType alternative", () => {
    const code = run(`import { ValueType } from "System";
function choose(text: string): ValueType | string { return text; }
function read(input: ValueType | string): string {
    if (is<string>(input)) return input;
    return "other";
}
export function main(): void {
    if (read(choose("word")) !== "word") throw new Error("base");
}`);
    assert.match(code, /internal static \w+ From\w+\((?:in )?(?:object|global::@System\.@ValueType) value\)/);
    assert.doesNotMatch(code, /implicit operator \w+\((?:in )?(?:object|global::@System\.@ValueType) value\)/);
});

test("nullable map results bind by value for string, integer and conditional reads", () => {
    const code = run(`import { Map } from "common:collections";
function read(names: Map<string, string>, counts: Map<string, uint32>, first: boolean): void {
    const prior = names.get("name");
    const count = counts.get("key");
    const selected = first ? names.get("name") : names.get("missing");
    if (prior === null || prior !== "value" || count === null || count !== 37) throw new Error("read");
    if (first) {
        if (selected === null || selected !== prior) throw new Error("present");
    } else if (selected !== null) {
        throw new Error("absent");
    }
}
export function main(): void {
    let names = new Map<string, string>();
    let counts = new Map<string, uint32>();
    names.set("name", "value");
    counts.set("key", 37);
    read(names, counts, true);
    read(names, counts, false);
}`);
    // One body for all values lends the entry. The caller reads a text or a number out of the loan.
    assert.equal(code.match(/internal static ref readonly V Get<K, V, KItems, VItems>\(/g)?.length, 1);
    assert.match(code, /string\? prior = (?:[\w:]+\.)*Absent\.Reference\(in names\.Get\("name"\)\);/);
    assert.match(code, /uint\? count = (?:[\w:]+\.)*Absent\.Read\(in counts\.Get\("key"\)\);/);
    assert.match(code, /string\? selected = first\s+\? (?:[\w:]+\.)*Absent\.Reference\(in names\.Get\("name"\)\)/);
    assert.doesNotMatch(code, /ref readonly (?:string|uint)\? \w+ = ref [^;]*\.Get\(/);
});
