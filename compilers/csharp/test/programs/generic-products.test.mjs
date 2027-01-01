import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { build, project } from "../support/project.mjs";
import { run } from "../support/generated-program.mjs";

test("a generic routine keeps every parameter with its own name, also where all applications agree", () => {
    const code = run(`function leaf<T>(x: T, n: int32): int32 { return n; }
function caller<U>(x: U, n: int32): int32 { return leaf<U>(x, n); }
function first<A, B>(a: owned<A>, b: B): origins<A, a> { return move(a); }
export function main(): void {
    const n = caller<int32>(5, 1) + caller<boolean>(true, 2);
    const left = first<int32, int32>(3, 6);
    const right = first<boolean, int32>(true, 7);
    if (n !== 3 || left !== 3 || !right) throw new Error("type arguments");
}`);
    assert.equal([...code.matchAll(/internal static int Leaf</g)].length, 1);
    assert.match(code, /int Caller<U>\(in U x, int n\)/);
    assert.match(code, /return Leaf<U>\(x, n\)/);
    assert.match(code, /A First<A, B>\(A a, in B b\)/);
});

test("a parameter with one argument in the whole program stays a parameter at a caller and its forwarded call", () => {
    const code = run(`function pick<K, V>(key: K, value: owned<V>): origins<V, value> { return move(value); }
function outer<A, B>(a: A, b: owned<B>): origins<B, b> { return pick<A, B>(a, move(b)); }
export function main(): void {
    if (outer<int32, int32>(2, 1) !== 1 || !outer<int32, boolean>(3, true)) throw new Error("partial");
}`);
    assert.match(code, /V Pick<K, V>\(in K key, V value\)/);
    assert.match(code, /B Outer<A, B>\(in A a, B b\)/);
    assert.match(code, /return Pick<A, B>\(a, b\)/);
    assert.match(code, /Outer<int, bool>\(3, true\)/);
});

test("an open read accepts a scalar expression and an inline record without changing the fixed input", () => {
    const code = run(`type Entry = { field: int32 };
function count<T>(value: T, fixed: int32): int32 { return fixed; }
export function main(): void {
    const entry: Entry = { field: 5 };
    if (count<int32>(entry.field + 2, 3) + count<Entry>(entry, 6) !== 9) throw new Error("read");
}`);
    assert.equal(code.match(/internal static int Count</g)?.length, 1);
    assert.match(code, /int Count<T>\(in T value, int @fixed\)/);
    assert.match(code, /Count<Entry>\(/);
    assert.match(code, /Count<int>\(/);
});

test("a generic receiver keeps its self type and a method demanded only on a later application", () => {
    const code = run(`type Marker = { label: int32 };
class Stamp<T> {
    position: uint32;
    constructor(n: uint32) { this.position = n; }
    same(other: Stamp<T>): boolean { return this.position === other.position; }
    positive(): boolean { return this.position > 0; }
}
export function main(): void {
    const a = new Stamp<int32>(1);
    const b = new Stamp<boolean>(2);
    const c = new Stamp<Marker>(3);
    if (!a.same(a) || !b.same(b) || !c.same(c) || !c.positive()) throw new Error("member");
}`);
    assert.equal(code.match(/internal struct Stamp/g)?.length, 1);
    assert.equal(code.match(/bool Same\(in Stamp<T> other\)/g)?.length, 1);
    assert.equal(code.match(/bool Positive\(\)/g)?.length, 1);
    assert.match(code, /new Stamp<Marker>\(3/);
    assert.match(code, /c\.Positive\(\)/);
});

test("nested nominal fields and routine arguments retain the original parameter order", () => {
    const code = run(`class Key<R> {
    index: uint32;
    constructor(at: uint32) { this.index = at; }
}
class Place<A, B> {
    from: Key<B>;
    to: Key<A>;
    constructor(left: owned<Key<B>>, right: owned<Key<A>>) { this.from = move(left); this.to = move(right); }
}
function distance<K, V>(p: Place<K, V>): uint32 { return p.to.index - p.from.index; }
export function main(): void {
    const left = new Place<int32, boolean>(new Key<boolean>(10), new Key<int32>(15));
    const right = new Place<boolean, int32>(new Key<int32>(14), new Key<boolean>(17));
    if (distance(left) !== 5 || distance(right) !== 3) throw new Error("nested");
}`);
    assert.equal(code.match(/internal struct Place/g)?.length, 1);
    assert.match(code, /Key<B> _from;/);
    assert.match(code, /Key<A> _to;/);
    assert.match(code, /Place\(Key<B> left, Key<A> right\)/);
    assert.match(code, /Distance<K, V>\(in Place<K, V> p\)/);
});

test("a generic product and its constructor preserve independent field binders", () => {
    const code = run(`class Pair<A, B> {
    left: origins<A, a>;
    right: origins<B, b>;
    constructor(a: owned<A>, b: owned<B>) {
        this.left = move(a);
        this.right = move(b);
    }
}
export function main(): void {
    const numbers = new Pair<int32, int32>(1, 2);
    const mixed = new Pair<int32, boolean>(3, true);
    const bits = new Pair<boolean, boolean>(true, false);
    if (!bits.left || bits.right || numbers.left !== 1 || numbers.right !== 2 || mixed.left !== 3 || !mixed.right) {
        throw new Error("fields");
    }
}`);
    assert.equal([...code.matchAll(/internal struct Pair</g)].length, 1);
    assert.match(
        code,
        /struct Pair<A, B, AItems, BItems> where AItems : struct, Items<A> where BItems : struct, Items<B>/,
    );
    assert.match(code, /A _left;/);
    assert.match(code, /B _right;/);
    assert.match(code, /internal Pair\(A a, B b\)/);
    assert.match(code, /new Pair<int, int, PlainItems<int>, PlainItems<int>>\(1, 2\)/);
    assert.match(code, /new Pair<int, bool, PlainItems<int>, PlainItems<bool>>\(3, true\)/);
});

test("a constant owner argument remains concrete in its constructor and in an open caller", () => {
    const code = run(`class Pair<A, B> {
    left: origins<A, a>;
    right: origins<B, b>;
    constructor(a: owned<A>, b: owned<B>) {
        this.left = move(a);
        this.right = move(b);
    }
}
function left<V>(pair: Pair<int32, V>): int32 { return pair.left; }
export function main(): void {
    const first = new Pair<int32, int32>(1, 2);
    const second = new Pair<int32, boolean>(3, true);
    if (left(first) !== 1 || left(second) !== 3) throw new Error("constant owner");
}`);
    // The one struct keeps both parameters, also the one that is the same in every application.
    assert.match(code, /struct Pair<A, B, AItems, BItems>/);
    assert.match(code, /A _left;/);
    assert.match(code, /B _right;/);
    assert.match(code, /Pair\(A a, B b\)/);
    assert.match(code, /int Left<V, VItems>\(in Pair<int, V, PlainItems<int>, VItems> pair\)/);
    assert.match(code, /new Pair<int, bool, PlainItems<int>, PlainItems<bool>>\(3, true\)/);
});

test("a generic product over an array carries the selected item policy through its constructor", () => {
    const code = run(`class Bucket<E> {
    rows: E[];
    constructor() { this.rows = []; }
}
export function main(): void {
    let numbers = new Bucket<int32>();
    let flags = new Bucket<boolean>();
    numbers.rows.push(12);
    flags.rows.push(true);
    if (numbers.rows[0] !== 12 || !flags.rows[0]) throw new Error("rows");
}`);
    assert.equal([...code.matchAll(/internal struct Bucket/g)].length, 1);
    assert.match(code, /struct Bucket<E, EItems> : StoredValue<Bucket<E, EItems>> where EItems : struct, Items<E>/);
    assert.match(code, /ListBlock<E, EItems> _rows;/);
    assert.match(code, /ListBlock<E, EItems>\.Adopt\(\[\]\)/);
    assert.match(code, /new Bucket<int, PlainItems<int>>\(\)/);
    assert.match(code, /new Bucket<bool, PlainItems<bool>>\(\)/);
});

test("a generic routine keeps its array product and element policy open at every use", () => {
    const code = run(`class Rows<E> {
    data: E[];
    constructor() { this.data = []; }
}
function empty<E>(): Rows<E> { return new Rows<E>(); }
function count<E>(rows: Rows<E>): uint32 { return rows.data.len(); }
function append<E>(rows: mut<Rows<E>>, item: owned<E>): void { rows.data.push(move(item)); }
function first<E>(rows: Rows<E>): borrow<E, rows> { return rows.data[0]; }
function at<E>(rows: Rows<E>, position: uint32): borrow<E, rows> { return rows.data[position]; }
export function main(): void {
    let a = empty<int32>();
    let b = empty<boolean>();
    append(a, 42);
    append(b, true);
    if (count(a) !== 1 || count(b) !== 1 || first(a) !== 42 || !first(b)) throw new Error("rows");
    if (at(a, 0) !== 42 || !at(b, 0)) throw new Error("at");
}`);
    assert.equal([...code.matchAll(/internal struct Rows/g)].length, 1);
    assert.match(code, /(Rows\w*)<E, EItems> Empty<E, EItems>\(\)/);
    assert.match(code, /return new Rows\w*<E, EItems>\(\);/);
    assert.match(code, /uint Count<E, EItems>\(in Rows\w*<E, EItems> rows\)/);
    assert.match(code, /void Append<E, EItems>\(ref Rows\w*<E, EItems> rows, E item\)/);
    // The one body lends the element, because E may be a type that cannot be copied.
    assert.match(code, /ref readonly E First<E, EItems>\(/);
    assert.match(code, /E At<E, EItems>\(\n {8}scoped in Rows\w*<E, EItems> rows, uint position\)/);
    assert.match(code, /return ref rows\._data\.At\(/);
});

test("a generic routine partitions a scalar read from readonly and writable aggregate places", () => {
    const code = run(`type Letter = { code: int32 };
type Flag = { bit: boolean };
class ItemsBox<E> {
    items: E[];
    constructor() { this.items = []; }
}
function getEntry<E>(box: ItemsBox<E>, at: uint32): borrow<E, box> { return box.items[at]; }
function editEntry<E>(box: mut<ItemsBox<E>>, at: uint32): mut<E, box> { return box.items[at]; }
export function main(): void {
    let letters = new ItemsBox<Letter>();
    let flags = new ItemsBox<Flag>();
    let numbers = new ItemsBox<int32>();
    letters.items.push({ code: 12 });
    flags.items.push({ bit: false });
    numbers.items.push(9);
    editEntry(letters, 0).code = 21;
    editEntry(flags, 0).bit = true;
    if (getEntry(letters, 0).code !== 21 || !getEntry(flags, 0).bit || getEntry(numbers, 0) !== 9) {
        throw new Error("items");
    }
}`);
    assert.match(
        code,
        /ref readonly E GetEntry<E, EItems>\(\n {8}scoped in ItemsBox<E, EItems> box, uint at\) where EItems : struct, Items<E>/,
    );
    assert.match(
        code,
        /ref E EditEntry<E, EItems>\(\n {8}scoped ref ItemsBox<E, EItems> box, uint at\) where EItems : struct, Items<E>/,
    );
    const edit = code.match(/ref E EditEntry<E, EItems>\([^]*?\n    \}/)?.[0];
    assert.ok(edit, "missing generic edit");
    assert.match(edit, /(?:return ref|ref E \w+ = ref) box\._items\.At\(/);
    assert.doesNotMatch(edit, /ref (?:Letter|Flag) \w+ = ref/);
    assert.match(code, /int GetEntry\w*\(in ItemsBox<int, PlainItems<int>> box,/);
});

test("imported products shadow the runtime even when only their neighbour is named", () => {
    const runtime = join(import.meta.dirname, "../../runtime");
    const names = new Set();
    for (const path of readdirSync(runtime, { recursive: true })) {
        if (!path.endsWith(".cs")) {
            continue;
        }
        const source = readFileSync(join(runtime, path), "utf8");
        if (!source.includes("namespace Tsonic.Runtime;")) {
            continue;
        }
        for (const declaration of source.matchAll(
            /^(?:internal|public) [^\n]*?\b(?:class|struct|interface|enum|delegate (?:ref )?\w+) (\w+)/gm,
        )) {
            names.add(declaration[1]);
        }
    }
    const all = [...names].sort();
    for (const name of ["Fault", "StringBoundary", "StringScalars", "Cell", "Binding", "Loan"]) {
        assert.ok(names.has(name), name);
    }
    const models = all.map(name => `class ${name} { n: int32; constructor() { this.n = 1; } }`).join("\n");
    const checks = all.map(name => `    total += new ${name}().n;`).join("\n");
    const code = run(
        `import { Anchor } from "./data/types.js";
function positive(x: int32): string {
    if (x < 0) throw new Error("negative");
    return "yes";
}
export function main(): void {
    const a = new Anchor();
    if (a.count() !== ${all.length}) throw new Error("count");
    try { positive(-1); } catch { return; }
    throw new Error("not caught");
}`,
        false,
        undefined,
        {
            "data/types.ts": `${models}
export class Anchor {
    count(): int32 {
        let total: int32 = 0;
${checks}
        return total;
    }
}`,
        },
    );
    assert.match(code, /using TsonicRuntime = global::Tsonic\.Runtime;/);
    assert.match(code, /catch \(TsonicRuntime\.Fault\b/);
    assert.doesNotMatch(code, /using Text = global::Tsonic\.Runtime\.Text;/);
    assert.doesNotMatch(code, /\bText\.Literal/);
    for (const name of all) {
        assert.ok(code.includes("struct " + name), name);
    }
});

test("a retained constant uses its single declared cell and preserves read access", () => {
    const source = `type Label = { number: int32 };
const label: Label = { number: 37 };
const offset: int32 = 5;
class View { readonly field: borrow<Label, value>; constructor(value: Label) { this.field = value; } }
function number(value: Label | null): int32 {
    if (value === null) return 0;
    return value.number;
}
export function main(): void {
    const view = new View(label);
    if (number(label) + offset !== 42 || view.field.number !== 37 || label.number !== 37 || number(label) !== 37) throw new Error("loan");
}`;
    const code = run(source);
    assert.match(code, /static readonly (?:global::Tsonic\.Runtime\.)?Cell<Label> \w+ = new\(/);
    assert.match(code, /const int Offset = 5;/);
    const cwd = project({ main: "src/main.ts", targets: ["csharp"] });
    const write = source.replace("if (number(label)", "label.number = 9; if (number(label)");
    assert.match(build(cwd, write, 1), /FIELD06|ACCESS01/);
    assert.doesNotMatch(code, /static \(\) => ref Label|Label\.value\s*=[^=]/);
});

test("an indexed block loan retains its selected element when a nested field escapes", () => {
    const code = run(`import { Map, Set } from "common:collections";
class Group {
    values: Set<string>;
    constructor() { this.values = new Set<string>(); }
}
class Table {
    rows: Map<uint32, Group>;
    constructor() { this.rows = new Map<uint32, Group>(); }
}
function add(group: mut<Group>, name: string): void { group.values.insert(name); }
function insert(rows: mut<Map<uint32, Group>>, at: uint32): void {
    add(rows[at], "right");
}
export function main(): void {
    let table = new Table();
    table.rows.set(1, new Group());
    table.rows.set(2, new Group());
    insert(table.rows, 2);
    if (!table.rows[2].values.contains("right") || table.rows[1].values.contains("right")) {
        throw new Error("wrong element");
    }
}`);
    assert.doesNotMatch(code, /return (?:global::Tsonic\.Runtime\.)?Loan\.Of\(\(\) => ref \w+\._value\)/);
});

test("a constructor returns its receiver on early and final successful exits", () => {
    run(`class Choice {
    value: int32;
    constructor(stop: boolean) {
        this.value = 17;
        if (stop) return;
        this.value = 42;
        return;
    }
}
export function main(): void {
    const a = new Choice(true);
    const b = new Choice(false);
    if (a.value !== 17 || b.value !== 42) throw new Error("constructor return");
}`);
});

test("one generic constructor serves different source arguments with identical CLR storage", () => {
    const code = run(`type Left = { count: int32 };
type Right = { ready: boolean };
type Choice = Left | Right;
class Rows<E> {
    data: E[];
    constructor() { this.data = []; }
}
function empty<E>(): Rows<E> { return new Rows<E>(); }
export function main(): void {
    const first = empty<Choice>();
    const second = empty<Choice | null>();
    const third = empty<boolean>();
    if (first.data.len() !== 0 || second.data.len() !== 0 || third.data.len() !== 0) throw new Error("rows");
}`);
    assert.equal(code.match(/public Rows\w*\(\)/g)?.length, 1);
    assert.equal(code.match(/internal static Rows\w*<[^>]+> Empty\b/g)?.length, 1);
    assert.match(code, /return new Rows\w*<E, EItems>\(\);/);
    assert.doesNotMatch(code, /static Rows<[^\n]+> Constructor/);
});

test("unchanged arguments reach their calls directly while mutable values keep their evaluation order", () => {
    const code = run(`const Limit: int32 = 20;
function stable(n: int32): int32 { return n + 1; }
function preserve(input: int32): int32 { return stable(input) + stable(Limit); }
function change(counter: mut<int32>): int32 { counter += 1; return counter; }
function combine(first: int32, last: int32): int32 { return first * 10 + last; }
export function main(): void {
    let counter: int32 = 4;
    if (preserve(3) !== 25 || combine(counter, change(counter)) !== 45) throw new Error("input order");
}`);
    const body = code.match(/internal static int Preserve\(int input\)[\s\S]*?\n    \}/)?.[0];
    assert.ok(body, "missing reader");
    assert.match(body, /Stable\(input\)/);
    assert.doesNotMatch(body, /= (?:input|Limit);/);
});

test("immutable text and its plain field reach read-only inputs without aliases", () => {
    const code = run(`type Options = { root: string };
const settingsName: string = "settings";
const defaults: Options = { root: "site" };
function equal(left: string, right: string): boolean { return left === right; }
function check(candidate: string): boolean {
    return equal(settingsName, candidate) || equal(defaults.root, candidate);
}
export function main(): void {
    if (!check("settings") || !check("site") || check("other")) throw new Error("input");
}`);
    const body = code.match(/internal static bool Check\([^]*?\n    \}/)?.[0];
    assert.ok(body, "missing reader");
    assert.match(body, /Equal\((?:\w+\.)*SettingsName, candidate\)/);
    assert.match(body, /Equal\((?:\w+\.)*Defaults\.(?:value\.)?_?[Rr]oot, candidate\)/);
    assert.doesNotMatch(body, /= (?:\w+\.)*(?:SettingsName|Defaults)\b/);
});

test("a runtime type hidden by a source namespace leaves native string names unchanged", () => {
    const code = run(
        `import { label } from "./text/labels";
function read(value: string): string { return value + "!"; }
export function main(): void {
    if (read(label()) !== "row!") throw new Error("runtime alias");
}`,
        false,
        undefined,
        { "text/labels.ts": 'export function label(): string { return "row"; }' },
    );
    assert.doesNotMatch(code, /using Runtime = global::Tsonic\.Runtime;/);
    assert.doesNotMatch(code, /using TsonicRuntime = global::Tsonic\.Runtime;/);
    assert.match(code, /string Read\((?:in )?string value\)/);
    assert.doesNotMatch(code, /global::Tsonic\.Runtime\.Text Read/);
});

test("a scalar traversal tries the shared role alternatives before numbering a position", () => {
    const code = run(`function count(caption: string): uint32 {
    let count: uint32 = 0;
    for (const letter of caption) count += 1;
    return count;
}
function from(caption: string, captionIndex: uint32): uint32 {
    let count: uint32 = captionIndex;
    for (const letter of caption) count += 1;
    return count;
}
export function main(): void {
    if (count("a😀") !== 2 || from("a😀", 3) !== 5) throw new Error("scalar positions");
}`);
    assert.match(code, /TryNextScalar\([^,]+, ref captionIndex, out var letter\)/);
    assert.match(code, /TryNextScalar\([^,]+, ref index, out var letter\)/);
});

test("clearing a borrowed option has no physical save for the absent payload", () => {
    const code = run(`import { Mutex } from "common:mutex";
type Row = { count: int32 };
function clear(lock: Mutex<Row | null>): void {
    let guard = lock.lock();
    if (guard.value === null) return;
    guard.value = null;
}
export function main(): void {
    const lock = new Mutex<Row | null>({ count: 42 });
    clear(lock);
    clear(lock);
    const guard = lock.lock();
    if (guard.value !== null) throw new Error("clear");
}`);
    const method = code.match(/static void Clear\([^)]*\)\s*\{[\s\S]*?\n    \}/)?.[0];
    assert.ok(method);
    assert.match(method, /= default\(Maybe<Row>\);/);
    assert.doesNotMatch(method, /byte \w+ = 0;/);
});

test("a static absent arm remains accessible beside a method with the same name", () => {
    const code = run(`class Token { value: int32; constructor(n: int32) { this.value = n; } }
type Answer = Token | boolean;
function answer(keep: boolean): Answer | null {
    if (!keep) return null;
    return new Token(42);
}
export function main(): void {
    if (answer(false) !== null || answer(true) === null) throw new Error("answer");
}`);
    assert.match(code, /return global::[\w.]+\.Answer\.Absent;/);
});

test("a generic incremental list uses the element and policy of its own receiver", () => {
    const code = run(`class Bucket<E> {
    rows: E[];
    constructor() { this.rows = []; }
}
function exchange<E>(bucket: mut<Bucket<E>>, index: uint32, item: owned<E>): origins<E, bucket> {
    const last = bucket.rows.len();
    if (index >= last) {
        let skipped: E[] = [move(item)];
        skipped.clear();
        throw new Error("index");
    }
    bucket.rows.push(move(item));
    bucket.rows.swap(index, last);
    return bucket.rows.remove(last);
}
export function main(): void {
    let numbers = new Bucket<int32>();
    let flags = new Bucket<boolean>();
    numbers.rows.push(4);
    flags.rows.push(true);
    if (exchange(numbers, 0, 5) !== 4 || !exchange(flags, 0, false)) throw new Error("old");
    try { exchange(numbers, 2, 7); throw new Error("missing"); } catch (error) {
        if (error.message !== "index") throw move(error);
    }
    if (numbers.rows[0] !== 5 || flags.rows[0]) throw new Error("new");
}`);
    assert.match(code, /ListBlock<E, EItems> \w+ = ListBlock<E, EItems>\.Adopt\(\[\]\)/);
});

test("runtime indexed reads check a single selector against the live list or slice length before later operands", () => {
    const code = run(`class Table {
    values: int32[];
    constructor() { this.values = [2, 3, 4]; }
}
function selectIndex(hits: mut<int32>, index: uint32): uint32 { hits += 1; return index; }
function next(hits: mut<int32>): int32 { hits += 10; return 5; }
function read(table: Table, i: uint32, hits: mut<int32>): int32 {
    return table.values[selectIndex(hits, i)] + next(hits);
}
function write(table: mut<Table>, i: uint32, hits: mut<int32>): void {
    table.values[selectIndex(hits, i)] = next(hits);
}
function part(items: Slice<int32>, i: uint32): int32 { return items[i]; }
export function main(): void {
    let table = new Table();
    table.values.pop();
    let hits: int32 = 0;
    try { read(table, 2, hits); throw new Error("missed read"); }
    catch (error) { if (error.message !== "The index is out of range") throw move(error); }
    if (hits !== 1) throw new Error("read order");
    try { write(table, 2, hits); throw new Error("missed write"); }
    catch (error) { if (error.message !== "The index is out of range") throw move(error); }
    if (hits !== 2) throw new Error("write order");
    write(table, 1, hits);
    if (read(table, 1, hits) !== 10 || hits !== 24) throw new Error("value");
    try { part(table.values.slice(1), 1); throw new Error("missed slice"); }
    catch (error) { if (error.message !== "The index is out of range") throw move(error); }
}`);
    assert.match(code, /\bvalues\.At\(|\._values\.At\(/);
    assert.match(code, /return items\.At\(\w+\b/);
    assert.doesNotMatch(code, /\.At\(\(uint\)/);
});

test("synthetic aliases preserve writable fields and the visible value of a narrowed keyword arm", () => {
    const code = run(`class Row {
    amount: int32;
    constructor() { this.amount = 1; }
}
function increment(value: mut<int32>): void { value += 2; }
function compare(left: string, right: string): boolean { return left === right; }
function apply(row: mut<Row>, path: string | null): boolean {
    if (path === null) return false;
    increment(row.amount);
    return compare(path, "ok") && path !== "wrong";
}
export function main(): void {
    let row = new Row();
    if (!apply(row, "ok") || row.amount !== 3 || apply(row, null)) throw new Error("field");
}`);
    assert.match(code, /Increment\(ref row\._amount\)/);
    assert.doesNotMatch(code, /ref readonly string @string = ref /);
});

test("long method headers break between parameters while short declarations stay compact", () => {
    const code = run(`function combine(left: int32, right: int32): int32 { return left + right; }
function addContributions(
    northernContribution: int32,
    southernContribution: int32,
    easternContribution: int32,
    westernContribution: int32,
): int32 {
    return combine(northernContribution, southernContribution) + combine(easternContribution, westernContribution);
}
export function main(): void {
    if (addContributions(1, 2, 3, 4) !== 10) throw new Error("wrong contributions");
}`);
    assert.match(code, /internal static int Combine\(int left, int right\)/);
    assert.match(
        code,
        /internal static int AddContributions\(\n {8}int northernContribution, int southernContribution, int easternContribution, int westernContribution\)/,
    );
});

test("a wide call breaks at actual arguments and keeps the nested call intact", () => {
    const code = run(`function next(value: int32): int32 { return value + 1; }
function sum(left: int32, middle: int32, right: int32): int32 { return left + middle + right; }
function total(
    firstContributionIncludingAdjustments: int32,
    secondContributionIncludingAdjustments: int32,
    thirdContributionIncludingAdjustments: int32,
): int32 {
    return sum(firstContributionIncludingAdjustments, next(secondContributionIncludingAdjustments), thirdContributionIncludingAdjustments);
}
export function main(): void {
    if (total(1, 2, 3) !== 7) throw new Error("wrong sum");
}`);
    assert.match(
        code,
        /return Sum\(\n {12}firstContributionIncludingAdjustments,\n {12}Next\(secondContributionIncludingAdjustments\),\n {12}thirdContributionIncludingAdjustments\);/,
    );
});

test("wide logical chains, conditional arms and union payloads break at expression boundaries", () => {
    const code = run(`type Amount = int32 | null;
function choose(
    firstContributionIncludingAdjustments: int32,
    secondContributionIncludingAdjustments: int32,
    thirdContributionIncludingAdjustments: int32
): Amount {
    if (firstContributionIncludingAdjustments < 0 || secondContributionIncludingAdjustments < 0 || thirdContributionIncludingAdjustments < 0)
        return null;
    return firstContributionIncludingAdjustments > secondContributionIncludingAdjustments
        ? firstContributionIncludingAdjustments
        : thirdContributionIncludingAdjustments;
}
export function main(): void {
    const a = choose(1, 2, 3);
    const b = choose(2, 1, 3);
    if (a === null || a !== 3 || b === null || b !== 2 || choose(1, -1, 2) !== null)
        throw new Error("grouping");
}`);
    const body = code.match(/\bChoose\(\n[^]*?\n    \}/)?.[0];
    assert.ok(body, code);
    assert.match(body, /\|\|\n {12}secondContributionIncludingAdjustments/);
    assert.doesNotMatch(body, /Tag = |Data = new /);
    assert.match(code, /public static implicit operator \w+\(int value\)/);
    assert.match(body, /\n +\? [^]*?\n +: /);
    assert.deepEqual(
        body.split("\n").filter(line => line.length > 120),
        [],
    );
});

test("a plain alternative continues as else if while work before a test stays inside the block", () => {
    const code = run(`function classify(n: int32): int32 {
    let result: int32 = 0;
    if (n === 0) result = 1;
    else if (n === 1) result = 2;
    else if (n === 2) result = 3;
    else {
        const remaining = n - 2;
        if (remaining === 1) result = 4;
        else result = 5;
    }
    return result;
}
export function main(): void {
    if (classify(0) !== 1 || classify(1) !== 2 || classify(2) !== 3 || classify(3) !== 4 || classify(4) !== 5)
        throw new Error("branch");
}`);
    const body = code.match(/int Classify\([^]*?\n    \}/)?.[0];
    assert.ok(body);
    assert.equal(body.match(/^ {8}else if \(/gm)?.length, 2, body);
    assert.match(body, /else\n {8}\{\n {12}int remaining = n - 2;\n {12}if /);
});

test("a selected static bound shares a readonly requirement and its forwarding caller", () => {
    const code = run(`interface Rule { score(): int32; }
class First implements Rule { score(): int32 { return 1; } }
class Second implements Rule { score(): int32 { return 2; } }
function ask<R extends Rule>(rule: R): int32 { return rule.score(); }
function again<U extends Rule>(rule: U): int32 { return ask<U>(rule); }
export function main(): void {
    if (again(new First()) !== 1 || again(new Second()) !== 2) throw new Error("static bound");
}`);
    assert.equal(code.match(/static abstract int Score\(in T self\);/g)?.length, 1);
    assert.match(
        code,
        /int Ask<R, RItems>\(in R rule\) where RItems : struct, Items<R>, CompilerServices\.ScoreItems<R>/,
    );
    assert.match(code, /return RItems\.Score\((?:in )?rule\);/);
    assert.equal(code.match(/internal static int (?:Ask|Again)\w*[<(]/g)?.length, 2);
    // A conversion to an interface would put the struct on the heap.
    assert.doesNotMatch(code, /\(ScoreItems<|\bas ScoreItems</);
});

test("a selected writable bound calls the member of the policy with the place itself", () => {
    const code = run(`interface Step { next(this: mut<this>, n: int32): int32; }
class First implements Step { next(this: mut<this>, n: int32): int32 { return n + 1; } }
class Second implements Step { next(this: mut<this>, n: int32): int32 { return n + 2; } }
function advance<R extends Step>(value: mut<R>, n: int32): int32 { return value.next(n); }
export function main(): void {
    let first = new First();
    let second = new Second();
    if (advance(first, 4) !== 5 || advance(second, 4) !== 6) throw new Error("writable bound");
}`);
    assert.match(code, /static abstract int Next\(ref T self, int n\);/);
    assert.match(code, /int Advance<R, RItems>\(\s*ref R value, int n\)/);
    assert.match(code, /return RItems\.Next\(ref value, n\);/);
    assert.equal(code.match(/internal static int Advance/g)?.length, 1);
    assert.match(code, /return value\.Next\(n\)/);
    assert.doesNotMatch(code, /static abstract int Next/);
});

test("ordinary overloads of storage helpers keep their authored receiver", () => {
    const code = run(`class Buffer {
    rows: int32[];
    constructor() { this.rows = []; }
    take(this: mut<this>, n: int32): void { this.rows.push(n); }
    end(n: uint32): int32 { return this.rows[n]; }
}
export function main(): void {
    let b = new Buffer();
    b.take(3);
    if (b.end(0) !== 3) throw new Error("storage member");
}`);
    assert.match(code, /void Take\(int n\)/);
    assert.match(code, /readonly int End\(uint n\)/);
    assert.match(code, /b\.Take\(3\)/);
    assert.match(code, /b\.End\(0U\)/);
    assert.match(code, /internal void End\(\)/);
});

test("a phantom type argument may name a record that physically contains the ID", () => {
    const code = run(`class Key<Row> {
    index: uint32;
    constructor(at: uint32) { this.index = at; }
}
class Root {
    id: Key<Child>;
    constructor() { this.id = new Key<Child>(4); }
}
class Child {
    root: Root;
    constructor() { this.root = new Root(); }
}
export function main(): void {
    const root = new Root();
    const number = new Key<uint32>(7);
    const flag = new Key<boolean>(9);
    const child = new Child();
    if (root.id.index + number.index + child.root.id.index + flag.index !== 24) throw new Error("declaration ordering");
}`);
    // Nothing of Row is stored. A written parameter would make .NET load Child while it loads Key<Child>.
    assert.equal(code.match(/struct Key\b/g)?.length, 1);
    assert.match(code, /internal Key _id;/);
    assert.doesNotMatch(code, /Key</);
    assert.doesNotMatch(code, /Cell<Root>/);
});

test("authored parameterless methods take priority over generated storage names", () => {
    const code = run(`class Buffer {
    rows: int32[];
    constructor() { this.rows = [3]; }
    take(this: mut<this>): int32 { this.rows[0] += 1; return this.rows[0]; }
    end(): int32 { return this.rows[0]; }
    takeStorage(): int32 { return this.rows[0]; }
}
class Packet {
    inner: Buffer;
    constructor(value: owned<Buffer>) { this.inner = move(value); }
}
export function main(): void {
    let b = new Buffer();
    if (b.take() !== 4 || b.end() !== 4 || b.takeStorage() !== 4) throw new Error("method");
    const packet = new Packet(move(b));
    if (packet.inner.end() !== 4) throw new Error("move");
}`);
    assert.match(code, /internal int Take\(\)/);
    assert.match(code, /internal readonly int End\(\)/);
    assert.match(code, /internal readonly int TakeStorage\(\)/);
    assert.match(code, /internal Buffer TakeStorage2\(\)/);
    assert.match(code, /\.EndStorage2\(\)/);
});

test("a generic array keeps equivalent item releases together and distinct paths apart", () => {
    const code = run(`import { drop } from "lang:classes";
class Left {
    n: int32;
    constructor() { this.n = 1; }
    @drop end(this: mut<Left>): void { this.n = 0; }
}
class Right {
    n: int32;
    constructor() { this.n = 2; }
    @drop end(this: mut<Right>): void { this.n = 0; }
}
class Rows<E> {
    data: E[];
    constructor() { this.data = []; }
}
function count<E>(rows: Rows<E>): uint32 { return rows.data.len(); }
export function main(): void {
    let a = new Rows<Left>();
    let b = new Rows<Right>();
    let c = new Rows<int32>();
    let d = new Rows<boolean>();
    a.data.push(new Left());
    b.data.push(new Right());
    c.data.push(3);
    d.data.push(true);
    if (count(a) + count(b) + count(c) + count(d) !== 4) throw new Error("rows");
}`);
    assert.equal([...code.matchAll(/internal struct Rows\w*<E, EItems>/g)].length, 1);
    assert.equal([...code.matchAll(/uint Count\w*<E, EItems>\(/g)].length, 1);
});

test("a generic class keeps its declaration module across aliases of different applications", () => {
    const code = run(
        `import { first } from "./left/alias.js";
import { second } from "./right/alias.js";
import type { Key } from "./domain/key.js";
function read<T>(value: Key<T>): uint32 { return value.index; }
export function main(): void {
    if (read(first()) !== 1 || read(second()) !== 2) throw new Error("home");
}`,
        false,
        undefined,
        {
            "domain/key.ts": `export class Key<T> {
    index: uint32;
    constructor(at: uint32) { this.index = at; }
}`,
            "left/alias.ts": `import { Key } from "../domain/key.js";
export type First = Key<boolean>;
export function first(): First { return new Key<boolean>(1); }`,
            "right/alias.ts": `import { Key } from "../domain/key.js";
export type Second = Key<int32>;
export function second(): Second { return new Key<int32>(2); }`,
        },
    );
    assert.match(code, /namespace Domain;[^]*?internal struct Key<T>/);
    assert.match(code, /uint Read<T>\(in Key<T> value\)/);
    assert.doesNotMatch(code, /struct (First|Second)</);
});

test("source-local type names and ambiguous imports use the two original type declarations", () => {
    const code = run(
        `import { Parcel as Western } from "./west/parcel";
import { Parcel as Eastern } from "./east/parcel";
export function main(): void {
    const first = new Western(2);
    const second = new Eastern(3);
    if (first.n + second.n !== 5) throw new Error("parcel");
}`,
        false,
        undefined,
        {
            "west/parcel.ts": "export class Parcel { n: int32; constructor(n: int32) { this.n = n; } }",
            "east/parcel.ts": "export class Parcel { n: int32; constructor(n: int32) { this.n = n; } }",
        },
    );
    assert.equal(code.match(/internal struct Parcel\b/g)?.length, 2);
    assert.match(code, /using Western = West\.Parcel;/);
    assert.match(code, /using Eastern = East\.Parcel;/);
    assert.doesNotMatch(code, /struct Parcel_\d+/);
});

test("support files resolve root and imported homonyms inside closed element layouts", () => {
    const code = run(
        `import { Parcel as Western } from "./west/parcel";
import { Parcel as Eastern } from "./east/parcel";
class Parcel { n: int32; constructor(n: int32) { this.n = n; } }
export function main(): void {
    const west: Western[] = [new Western(2)];
    const east: Eastern[] = [new Eastern(3)];
    const local: Parcel[] = [new Parcel(5)];
    if (west[0].n + east[0].n + local[0].n !== 10) throw new Error("parcel");
}`,
        false,
        undefined,
        {
            "west/parcel.ts": "export class Parcel { n: int32; constructor(n: int32) { this.n = n; } }",
            "east/parcel.ts": "export class Parcel { n: int32; constructor(n: int32) { this.n = n; } }",
        },
    );
    assert.equal(code.match(/internal struct Parcel\b/g)?.length, 3);
    assert.doesNotMatch(code, /struct Parcel_\d+/);
    assert.match(code, /using Western = West\.Parcel;/);
    assert.match(code, /using Eastern = East\.Parcel;/);
});

test("types in one namespace use a distinguishing file word before a number", () => {
    const code = run(
        `import { Parcel as Original } from "./shipping/order";
import { Parcel as Replacement } from "./shipping/stock";
export function main(): void {
    const a = new Original(7);
    const b = new Replacement(8);
    if (a.n + b.n !== 15) throw new Error("delivery");
}`,
        false,
        undefined,
        {
            "shipping/order.ts": "export class Parcel { n: int32; constructor(n: int32) { this.n = n; } }",
            "shipping/stock.ts": "export class Parcel { n: int32; constructor(n: int32) { this.n = n; } }",
        },
    );
    assert.equal(code.match(/internal struct Parcel\b/g)?.length, 1);
    assert.equal(code.match(/internal struct (?:Order|Stock)Parcel\b/g)?.length, 1);
    assert.doesNotMatch(code, /struct Parcel_\d+/);
});

test("present union arguments and returns use the destination conversion exactly once", () => {
    const code = run(`class Left { n: int32; constructor(n: int32) { this.n = n; } }
class Right { n: int32; constructor(n: int32) { this.n = n; } }
type Choice = Left | Right;
function choose(n: int32): Choice { if (n < 0) return new Left(n); return new Right(n); }
function value(x: owned<Choice>): int32 { if (is<Left>(x)) return x.n; return x.n + 1; }
export function main(): void {
    if (value(new Left(2)) !== 2 || value(choose(4)) !== 5) throw new Error("conversion");
}`);
    assert.match(code, /return new Left\(n\);/);
    assert.match(code, /Value\(new Left\(2\)\)/);
    assert.doesNotMatch(code, /return new Choice \{ Tag =/);
    assert.equal(code.match(/implicit operator Choice\(/g)?.length, 2);
});

test("an unchanged ref argument stays on the original local while another argument runs", () => {
    const code = run(`class Acc { n: int32; constructor() { this.n = 1; } }
function update(value: mut<Acc>, n: int32): void { value.n += n; }
function count(n: mut<int32>): int32 { n += 1; return n; }
function step(value: mut<Acc>, n: mut<int32>): void { update(value, count(n)); }
export function main(): void {
    let result = new Acc();
    let n: int32 = 2;
    step(result, n);
    if (result.n !== 4 || n !== 3) throw new Error("alias");
}`);
    assert.doesNotMatch(code, /ref Acc \w+ = ref value;/);
    assert.match(code, /Update\(ref value,/);
});

test("a nonescaping read distinguishes a whole union from a lent payload", () => {
    const code = run(`class Other { n: int32; constructor(n: int32) { this.n = n; } }
type Either = int32 | Other;
function read(item: Either): int32 {
    if (is<Other>(item)) return item.n;
    return item;
}
function mixed(item: Either): int32 {
    if (is<Other>(item)) return item.n;
    return item;
}
export function main(): void {
    let x: Either = new Other(7);
    if (read(x) + mixed(x) + mixed(4) !== 18) throw new Error("read");
}`);
    assert.match(code, /int Read\(in Either item\)/);
    assert.doesNotMatch(code, /Read\(UnionLoan/);
    assert.match(code, /int Mixed\((?:in )?UnionLoan item\)/);
});

test("a read widens only sources with payloads of at most sixteen bytes", () => {
    const code = run(`class Pair { a: uint64; b: uint64; constructor() { this.a = 3; this.b = 4; } }
class More { pair: Pair; c: uint8; constructor() { this.pair = new Pair(); this.c = 5; } }
type Small = Pair | null;
type Big = More | null;
type Target = Pair | More | null;
function acceptSmall(x: Target): boolean { return is<Pair>(x); }
function acceptBig(x: Target): boolean { return is<More>(x); }
function small(x: Small): boolean { return acceptSmall(x); }
function big(x: Big): boolean { return acceptBig(x); }
export function main(): void {
    const a: Small = new Pair();
    const b: Big = new More();
    if (!small(a) || !big(b) || small(null) || big(null)) throw new Error("width");
}`);
    assert.match(code, /bool AcceptSmall\(in Target x\)/);
    assert.match(code, /bool AcceptBig\((?:in )?UnionLoan x\)/);
});

test("text compares and returns native literals in source order", () => {
    const code = run(`function mention(code: string, alt: string): string {
    if (code === "SYN03") return "token";
    if ("END" !== code && code === alt) return "same";
    return "other";
}
export function main(): void {
    if (mention("SYN03", "") !== "token" || mention("END", "END") !== "other" || mention("X", "X") !== "same")
        throw new Error("comparison");
}`);
    assert.match(code, /code == "SYN03"/);
    assert.match(code, /"END" != code/);
    assert.match(code, /code == alt/);
    assert.match(code, /return "token";/);
    assert.doesNotMatch(code, /Text\.Equal\(/);
});

test("an unnamed optional closes a phantom loading cycle without splitting other uses", () => {
    const code = run(`class Key<T> {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
class Entry {
    parent: Key<Entry> | null;
    constructor(n: int32) { this.parent = n > 0 ? new Key<Entry>(n) : null; }
}
export function main(): void {
    const first = new Entry(7);
    const last = new Entry(0);
    const text = new Key<string>(2);
    const flag = new Key<boolean>(3);
    if (first.parent === null || first.parent.n + text.n + flag.n !== 12 || last.parent !== null)
        throw new Error("layout");
}`);
    assert.equal(code.match(/struct Key\b/g)?.length, 1);
    assert.match(code, /Key\? _parent/);
    assert.doesNotMatch(code, /Key</);
    assert.match(code, /Key<bool>/);
    assert.match(code, /Key<string>/);
});

test("a generic class and its function call two members of one bound through the policy", () => {
    const code = run(`interface Step { next(this: mut<this>, n: int32): int32; size(): int32; }
class First implements Step {
    n: int32;
    constructor(n: int32) { this.n = n; }
    next(this: mut<First>, n: int32): int32 { this.n += n; return this.n; }
    size(): int32 { return 1; }
}
class Second implements Step {
    text: string;
    constructor(text: string) { this.text = text; }
    next(this: mut<Second>, n: int32): int32 { this.text = this.text + "x"; return n * 2; }
    size(): int32 { return 2; }
}
class Holder<R extends Step> {
    rule: R;
    constructor(rule: owned<R>) { this.rule = move(rule); }
    step(this: mut<this>, n: int32): int32 { return advance<R>(this.rule, n) + this.rule.size(); }
}
function advance<R extends Step>(value: mut<R>, n: int32): int32 { return value.next(n); }
export function main(): void {
    let a = new First(3);
    let b = new Second("b");
    if (advance<First>(a, 4) !== 7 || advance<Second>(b, 4) !== 8 || b.text !== "bx") throw new Error("advance");
    let c = new Holder<First>(new First(1));
    let d = new Holder<Second>(new Second("d"));
    if (c.step(2) !== 4 || d.step(5) !== 12) throw new Error("step");
}`);
    assert.match(code, /return RItems\.Next\(ref value, n\);/);
    assert.match(code, /Advance<R, RItems>\(ref this\._rule, n\) \+ RItems\.Size\(in this\._rule\)/);
    assert.equal(code.match(/internal struct Holder\b/g)?.length, 1);
    assert.equal(code.match(/internal static int Advance/g)?.length, 1);
});

test("one body takes the declared union when shared narrows the input of an application", () => {
    const code = run(`class Pair { a: uint64; b: uint64; constructor() { this.a = 3; this.b = 4; } }
class More { pair: Pair; c: uint8; constructor() { this.pair = new Pair(); this.c = 5; } }
type Target = Pair | More | null;
class Seen<T> {
    value: origins<T, item>; small: boolean;
    constructor(item: owned<T>, part: Target) { this.value = move(item); this.small = is<Pair>(part); }
}
function kind<T>(value: T, part: Target): int32 { return is<Pair>(part) ? 1 : part === null ? 0 : 2; }
function inspect(item: More | null): boolean { return new Seen<int32>(1, item).small; }
function look(item: More | null): int32 { return kind<int32>(1, item); }
export function main(): void {
    if (look(null) !== 0 || look(new More()) !== 2) throw new Error("narrow");
    const item: Target = new Pair();
    if (kind<boolean>(true, item) !== 1) throw new Error("whole");
    if (inspect(new More()) || inspect(null) || !new Seen<boolean>(true, item).small) throw new Error("form");
}`);
    assert.equal(code.match(/internal static int Kind\w*[<(]/g)?.length, 1);
    assert.equal(code.match(/internal struct Seen\b/g)?.length, 1);
});

test("a phantom key carries an unaddressed inline product without an unassigned field", () => {
    const code = run(`class Point { x: int32; constructor(x: int32) { this.x = x; } }
class Phantom { point: Point; constructor(n: int32) { this.point = new Point(n); } }
class Key<T> { n: int32; constructor(n: int32) { this.n = n; } }
export function main(): void {
    const key = new Key<Phantom>(6);
    const flag = new Key<boolean>(2);
    if (key.n + flag.n !== 8) throw new Error("key");
}`);
    assert.match(code, /Point _point \{ get; set; \}/);
});

test("an imported declaration and an anonymous layout can expose the same name", () => {
    const code = run(
        `import { RecordValue } from "./rows/description";
import { read } from "./worker/read";
export function main(): void {
    const literal: { value: int32 } = { value: 4 };
    const record = new RecordValue(7);
    if (literal.value + read(record) !== 11) throw new Error("lookup");
}`,
        false,
        undefined,
        {
            "rows/description.ts": "export class RecordValue { n: int32; constructor(n: int32) { this.n = n; } }",
            "worker/read.ts":
                'import { RecordValue } from "../rows/description"; export function read(row: RecordValue): int32 { return row.n; }',
        },
    );
    assert.match(code, /namespace Rows;[\s\S]*struct RecordValue\b/);
    assert.equal(code.match(/struct RecordValue\b/g)?.length, 1);
    assert.doesNotMatch(code, /using \w+ = Rows\.RecordValue;/);
});

test("an open requirement propagates a failing witness and preserves a selected local catch", () => {
    const code = run(`interface Rule { score(n: int32): int32; }
class First implements Rule { score(n: int32): int32 { return n; } }
class Second implements Rule {
    score(n: int32): int32 { if (n < 0) throw new Error("negative"); return n; }
}
function ask<R extends Rule>(r: R, n: int32): int32 {
    if (n === 123) throw new Error("stop");
    return r.score(n);
}
function handle<R extends Rule>(r: R, n: int32): int32 {
    try { return r.score(n); } catch (error) { return 7; }
}
export function main(): void {
    if (ask(new First(), -1) !== -1 || ask(new Second(), 2) !== 2) throw new Error("ok");
    if (handle(new First(), -2) !== -2 || handle(new Second(), -2) !== 7) throw new Error("caught");
    try { ask(new Second(), -3); } catch (error) { if (error.message === "negative") return; }
    throw new Error("propagation");
}`);
    assert.equal(code.match(/internal static int Ask\w*[<(]/g)?.length, 1);
    assert.match(code, /return RItems\.Score\((?:in )?r, n\)/);
});
