import assert from "node:assert/strict";
import { application, moduleSource, sdkTargets } from "../support/project.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import test from "node:test";

function run(source) {
    const cwd = temporaryDirectory("csharp owners ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({
            main: "src/main.ts",
            targets: ["csharp"],
            slash: { module: "common:pattern", export: "literal" },
        }),
    );
    writeFileSync(join(cwd, "src/main.ts"), source);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], {
        cwd,
        timeout: 30000,
        maxBuffer: 16 * 1024 * 1024,
    });
    return cwd;
}

test("release a nullable chain of native owners without recursive calls", () => {
    run(`import { reference } from "lang:classes";
@reference class Node {
    next: Node | null;
    n: int32;
    constructor(next: owned<Node | null>, n: int32) { this.next = move(next); this.n = n; }
}
export function main(): void {
    let head: Node | null = null;
    for (let i: int32 = 0; i < 300000; i += 1) head = new Node(move(head), i);
    while (head === null || head.n !== 299999) {}
}
`);
});

test("a hook runs before a child and a sibling remains live after descending", () => {
    run(`import { reference, drop } from "lang:classes";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Mark>): void { while (this.n < 0) {} }
}
class CheckedMark {
    mark: Mark;
    constructor() { this.mark = new Mark(-1); }
    @drop end(this: mut<CheckedMark>): void { this.mark.n = 1; }
}
@reference class Chain {
    mark: CheckedMark;
    next: Chain | null;
    constructor(child: owned<Chain | null>) { this.mark = new CheckedMark(); this.next = move(child); }
}
export function main(): void {
    let head: Chain | null = null;
    for (let i: int32 = 0; i < 150000; i += 1) head = new Chain(move(head));
}
`);
});

test("shared payload, list clear and map replacement run the element hook once", () => {
    run(`import { Arc } from "common:arc";
import { Map } from "common:collections";
import { drop } from "lang:classes";
class Ticket {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Ticket>): void {
        while (this.id === 0) {}
        this.id = 0;
    }
}
export function main(): void {
    let tickets: Ticket[] = [];
    tickets.push(new Ticket(1));
    tickets.push(new Ticket(2));
    let map = new Map<int32, Ticket>();
    map.set(7, tickets.remove(0));
    map.set(7, new Ticket(3));
    const a = new Arc<Ticket>(new Ticket(4));
    const b = a.clone();
    if (a.value.id !== 4 || b.value.id !== 4) {
        throw new Error("stored record field");
    }
    tickets.clear();
    map.clear();
}
`);
});

test("a list of native owners transfers exactly one selected object", () => {
    run(`import { reference } from "lang:classes";
@reference class Box {
    id: int32;
    constructor(id: int32) { this.id = id; }
}
export function main(): void {
    let items: Box[] = [new Box(1), new Box(2)];
    const first = items.remove(0);
    while (first.id !== 1 || items[0].id !== 2) {}
}
`);
});

test("recursive lists and maps drain from their last live element", () => {
    run(`import { Map } from "common:collections";
class Many { rows: Many[]; constructor() { this.rows = []; } }
class Named {
    rows: Map<int32, Named>;
    constructor() { this.rows = new Map<int32, Named>(); }
}
export function main(): void {
    let many = new Many();
    let named = new Named();
    for (let i: int32 = 0; i < 150000; i += 1) {
        let outer = new Many();
        outer.rows.push(move(many));
        many = move(outer);
    }
    // HLD 03 section 9: Rc, Arc and Map may use stack for each level.
    for (let i: int32 = 0; i < 1000; i += 1) {
        let other = new Named();
        other.rows.set(i, move(named));
        named = move(other);
    }
    while (many.rows.len() !== 1 || named.rows.len() !== 1) {}
}
`);
});

test("nested closures and boxed interface owners share a bounded work stack", () => {
    run(`import { drop } from "lang:classes";
interface Sized { size(): int32; }
class Zero implements Sized {
    n: int32;
    constructor() { this.n = 0; }
    size(): int32 { return this.n; }
    @drop end(this: mut<Zero>): void { while (this.n !== 0) {} }
}
class Wrapped implements Sized {
    inner: Sized;
    constructor(inner: owned<Sized>) { this.inner = move(inner); }
    size(): int32 { return 1; }
}
function wrap(inner: owned<() => int32>): () => int32 {
    return move(() => { const previous: borrow<() => int32> = inner; return 1; });
}
export function main(): void {
    let receiver: Sized = new Zero();
    let call: () => int32 = () => 0;
    for (let i: int32 = 0; i < 150000; i += 1) {
        receiver = new Wrapped(move(receiver));
        call = wrap(move(call));
    }
    while (receiver.size() !== 1 || call() !== 1) {}
}
`);
});

test("the last shared claim releases a chain through nullable payloads", () => {
    run(`import { Arc } from "common:arc";
import { drop } from "lang:classes";
class Owned {
    n: int32;
    next: Arc<Owned> | null;
    constructor(n: int32, next: owned<Arc<Owned> | null>) { this.n = n; this.next = move(next); }
    @drop end(this: mut<Owned>): void { while (this.n < 0) {} }
}
export function main(): void {
    let head = new Arc<Owned>(new Owned(0, null));
    // HLD 03 section 9: Rc, Arc and Map may use stack for each level.
    for (let i: int32 = 1; i < 1000; i += 1) head = new Arc<Owned>(new Owned(i, move(head)));
    const second = head.clone();
}
`);
});

test("a record may keep a loan and independently own a text", () => {
    run(`import { drop } from "lang:classes";
class View {
    value: borrow<int32, input>;
    label: string;
    constructor(input: int32) { this.value = input; this.label = "ab" + "cd"; }
    @drop end(this: mut<View>): void {
        while (this.label !== "abcd" || this.value !== 9) {}
    }
}
export function main(): void {
    const number: int32 = 9;
    const record = new View(number);
    while (record.value !== 9 || record.label !== "abcd") {}
}
`);
});

test("borrow a constant value object with an owned aggregate field", () => {
    run(`class Pair {
    values: int32[2];
    constructor() { this.values = [6, 9]; }
}
const pair = new Pair();
function right(input: Pair): borrow<int32, input> { return input.values[1]; }
function identity(input: string): borrow<string, input> { return input; }
export function main(): void {
    const nine: borrow<int32> = right(pair);
    const stable = "stable";
    const word: borrow<string> = identity(stable);
    while (nine !== 9 || word !== "stable") {}
}
`);
});

test("skipped pattern elements have a single owner even after removing the source list", () => {
    run(`import { drop } from "lang:classes";
class Ticket {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Ticket>): void { while (this.id === 0) {} this.id = 0; }
}
export function main(): void {
    let tickets = [new Ticket(1), new Ticket(2), new Ticket(3), new Ticket(4)];
    const [first, , third, ...tail] = move(tickets);
    while (first === null || first.id !== 1 || third === null || third.id !== 3 || tail.len() !== 1) {}
}
`);
});

test("pattern, pop and map conversion keep the active arm of a union", () => {
    run(`import { Map } from "common:collections";
export function main(): void {
    let list: (int32 | string | null)[] = ["hello"];
    const [first, missing = null] = move(list);
    let table = new Map<int32, int32 | string>();
    table.set(1, "text");
    const old = table.replace(1, 42);
    const last = table.remove(1);
    const absent = table.remove(2);
    let other: (int32 | string)[] = [42];
    const popped = other.pop();
    while (!is<string>(first) || first !== "hello" || missing !== null || !is<string>(old) || old !== "text" ||
           !is<int32>(last) || last !== 42 ||
           absent !== null || !is<int32>(popped) || popped !== 42) {}
}
`);
});

test("return a borrowed delivery directly and through a read union", () => {
    run(`interface Sized { size(): int32; }
class Node implements Sized {
    n: int32;
    constructor(n: int32) { this.n = n; }
    size(): int32 { return this.n; }
}
function lend(node: Node): borrow<Sized, node> { return node; }
function maybe(node: Node): borrow<Sized | null, node> { return lend(node); }
export function main(): void {
    const value = new Node(29);
    const first: borrow<Sized> = lend(value);
    const second: borrow<Sized | null> = maybe(value);
    while (first.size() !== 29 || second === null || second.size() !== 29) {}
}
`);
});

test("widen a record that owns a hook, an indirect object and native storage", () => {
    run(`import { reference, drop } from "lang:classes";
class Title {
    text: string;
    constructor(text: string) { this.text = text + "!"; }
    @drop end(this: mut<Title>): void { while (this.text !== "ok!") {} }
}
@reference class Payload {
    title: Title;
    constructor(text: string) { this.title = new Title(text); }
}
class Bag {
    item: Payload;
    values: int32[];
    label: string;
    constructor() { this.item = new Payload("ok"); this.values = [7]; this.label = "pair"; }
    @drop end(this: mut<Bag>): void {
        while (this.item.title.text !== "ok!" || this.values.len() === 0 || this.label !== "pair") {}
        for (const value of this.values) { while (value !== 7) {} break; }
    }
}
function open(): Bag | null { return new Bag(); }
export function main(): void {
    let a: Bag | null = open();
    let items: (Bag | null)[] = [move(a), null, open()];
    const [first, , last] = move(items);
    while (first === null || first.item.title.text !== "ok!" || last === null || last.values[0] !== 7) {}
}
`);
});

test("a copy lookup keeps the text inside a nested value after clear", () => {
    run(`import { Map } from "common:collections";
type Label = { name: string };
type Box = { inner: Label };
export function main(): void {
    let values = new Map<int32, Box>();
    values.set(0, { inner: { name: "retained" + " value" } });
    const found = values.get(0);
    if (found === null) throw new Error("missing");
    const got = found.inner.clone();
    values.clear();
    while (got.name !== "retained value") {}
}
`);
});

test("a list of function values owns each closure until removal", () => {
    run(`function make(n: int32): () => int32 { return move(() => n); }
export function main(): void {
    let fs: (() => int32)[] = [make(3), make(4)];
    const f = fs.remove(0);
    fs.clear();
    while (f() !== 3) {}
}
`);
});

test("a synchronously returned task is joined and a nested result is consumed separately", () => {
    run(`async function number(): Task<int32> { return 7; }
async function nested(): Task<Task<int32>> { return number(); }
async function verify(): Task<void> {
    const inner = await nested();
    const actual = await move(inner);
    while (actual !== 7) {}
}
export function main(): Task<void> { return verify(); }
`);
});

test("an early async failure arrives at await and a background call transfers its result", () => {
    run(`async function fail(): Task<int32> { throw new Error("early"); }
async function empty(): Task<void> {}
export async function main(): Task<void> {
    const pending = fail();
    empty();
    let caught = false;
    try { const unexpected = await move(pending); }
    catch (error) { caught = error.message === "early"; }
    while (!caught) {}
}
`);
});

test("direct and protected synchronous generators share one consumer", () => {
    const cwd = run(`import { Sequence } from "lang:sequences";
function* direct(): Sequence<int32> {
    yield 1;
    yield 2;
}
function* guarded(): Sequence<int32> {
    try { yield 1; throw new Error("continue"); }
    catch (error) { yield 2; }
}
function check(values: owned<Sequence<int32>>): void {
    let n: int32 = 0;
    for (const v of move(values)) n = n * 10 + v;
    while (n !== 12) {}
}
export function main(): void {
    check(direct());
    check(guarded());
    let sum: int32 = 0;
    for (const n of direct()) { sum += n; break; }
    for (const n of direct()) sum += n;
    if (sum !== 4) throw new Error("iteration");
}
`);
    const code = moduleSource(cwd);
    assert.match(code, /IEnumerator<int> Items\d+\(/);
    const requests = code.match(/\.MoveNext\(out \w+\)/g) ?? [];
    const transfers = code.match(/foreach \(int \w+ in /g) ?? [];
    assert.equal(requests.length + transfers.length, 3);
    assert.ok(transfers.length > 0);
    assert.ok(requests.length > 0);
    assert.doesNotMatch(code, /!\.Current;/);
    assert.match(code, /@?\w+\.End\(\);/);
});

test("an async sequence produces each owned task only on request", () => {
    run(`import { AsyncSequence } from "lang:sequences";
async function answer(): Task<int32> { return 6; }
async function* items(): AsyncSequence<Task<int32>> {
    yield answer();
    yield answer();
}
export async function main(): Task<void> {
    let n: int32 = 0;
    for await (const item of items()) {
        const value = await move(item);
        n += value;
        break;
    }
    while (n !== 6) {}
}
`);
});

test("unicode pattern search keeps the prefix, restores captures and advances over whole scalars", () => {
    run(String.raw`import { Match, RegExp } from "common:pattern";
import { start, next, replaceAll, split, join } from "common:text";
function mark(hit: Match): string { return hit.group(0) ?? "bad"; }
export function main(): void {
    const text = "😀AbAb";
    const first = text.next(text.start());
    if (first === null) throw new Error("position");
    const hit = /(?<=(😀))(?<w>\p{Lowercase_Letter}b)\k<w>$/i.find(text, first);
    if (hit === null) throw new Error("match");
    const prefix = hit.group(1);
    const word = hit.group("w");
    if (prefix === null || prefix !== "😀" || word === null || word !== "Ab") throw new Error("prefix");
    const last = /(a|(b))+/.find("ba");
    if (last === null || last.group(2) !== null) throw new Error("reset");
    if ("😀".replaceAll(/(?:)/, "-") !== "-😀-") throw new Error("advance");
    if ("aa".replaceAll(/a/, "$1") !== "$1$1") throw new Error("literal");
    if ("abc".replaceAll(/\w/, mark) !== "abc") throw new Error("rewrite");
    if ("😀".split(/(?:)/).len() !== 1 || "a,b".split(/(,)/).join("|") !== "a|b") throw new Error("split");
    let count: uint32 = 0;
    for (const part of /(?:)/.findAll("😀")) {
        if (part.text() !== "") throw new Error("empty");
        count += 1;
    }
    if (count !== 2) throw new Error("last");
}
`);
});

test("dynamic patterns use shared grammar and flag errors", () => {
    run(`import { RegExp } from "common:pattern";
function problem(source: string, flags: string): string {
    try {
        const pattern = new RegExp(source, flags);
        return pattern.test("Ab") ? "yes" : "no";
    } catch (error) { return error.message; }
}
export function main(): void {
    if (problem("^ab$", "i") !== "yes") throw new Error("fold");
    if (problem("a", "ii") !== "This flag stands twice") throw new Error("duplicate");
    if (problem("a", "g") !== "There is no flag g. Use findAll or replaceAll") throw new Error("flags");
    if (problem("(", "g") !== problem("(", "")) throw new Error("order");
    if (new RegExp("b").test("a")) throw new Error("default");
}`);
});

test("separately backed records copy independently through a union", () => {
    const names = Array.from({ length: 257 }, (_, i) => "field" + i);
    const fields = names.map(key => key + ": int32").join("; ");
    const values = names.map((key, i) => key + ": " + i).join(", ");
    run(`type Large = { ${fields} };
function take(input: owned<Large | null>): int32 {
    if (input === null) return -1;
    return input.field256;
}
export function main(): void {
    let a: Large = { ${values} };
    let b = a.clone();
    b.field256 = 9;
    if (take(move(b)) !== 9 || a.field256 !== 256 || a.field0 !== 0) throw new Error("backing");
}`);
});

test("an unconditional finalizer error replaces pending results of unrelated types", () => {
    run(`function replaced(flag: boolean, fail: boolean) {
    try {
        if (flag) return "pending";
        return 2;
    } finally { if (fail) throw new Error("replaced"); }
}
export function main(): void {
    const text = replaced(true, false);
    const number = replaced(false, false);
    if (!is<string>(text) || text !== "pending" || !is<int32>(number) || number !== 2) throw new Error("pending");
    try { replaced(true, true); throw new Error("missed"); }
    catch (error) { if (error.message !== "replaced") throw move(error); }
    try { replaced(false, true); throw new Error("missed"); }
    catch (error) { if (error.message !== "replaced") throw move(error); }
}`);
});

test("a read of a caught error survives a wait and a pending result survives cleanup or error", () => {
    run(`async function tick(): Task<void> {}
async function read(message: owned<string>): Task<string> {
    await tick();
    return move(message);
}
async function result(change: boolean): Task<string> {
    let pending = "";
    try { throw new Error("old"); }
    catch (error) { pending = await read(error.message); }
    try { return move(pending); }
    finally {
        await tick();
        if (change) throw new Error("new");
    }
}
export async function main(): Task<void> {
    const first = await result(false);
    let second = "";
    try { await result(true); throw new Error("missed"); }
    catch (error) { second = error.message; }
    if (first !== "old" || second !== "new") throw new Error("result");
}`);
});

test("a caught error is readable from a captured function during a wait", () => {
    run(`async function tick(): Task<void> {}
export async function main(): Task<void> {
    try { throw new Error("captured"); }
    catch (error) {
        const message = error.message;
        const get = move((): string => message);
        await tick();
        if (get() !== "captured") throw new Error("lost");
    }
}`);
});

test("loops over fixed arrays, growing lists and slices keep their respective owners", () => {
    run(`import { comptime } from "lang:comptime";
function fixedSum<N extends comptime<uint32>>(values: int32[N]): int32 {
    let result: int32 = 0;
    for (const value of values) { result += value; }
    return result;
}
function listSum(values: int32[]): int32 {
    let result: int32 = 0;
    for (const value of values) { result += value; }
    return result;
}
function sliceSum(values: Slice<int32>): int32 {
    let result: int32 = 0;
    for (const value of values) { result += value; }
    return result;
}
function consume(values: owned<int32[]>): uint32 { return values.len(); }
function count<N extends comptime<uint32>>(values: owned<int32[N]>): uint32 { return values.len(); }
export function main(): void {
    const fixed: int32[2] = [2, 5];
    let rows: int32[] = [2, 3, 4];
    if (fixedSum<2>(fixed) !== 7 || listSum(rows) !== 9 || sliceSum(rows.slice(1)) !== 7) { throw new Error("sum"); }
    if (consume(move(rows)) !== 3 || count<2>(move(fixed)) !== 2) { throw new Error("owner"); }
}`);
});

test("an error stored in a record, a list and a union retains its message", () => {
    run(`type Row = { message: Error, id: int32 };
function get(value: Error | string): string {
    if (is<Error>(value)) return value.message;
    return value;
}
async function fetch(): Task<Error> { return new Error("original"); }
export async function main(): Task<void> {
    const error = await fetch();
    let rows: Row[] = [];
    rows.push({ message: move(error), id: 1 });
    if (get(rows[0].message) !== "original" || get("other") !== "other") throw new Error("wrong tag");
    try { throw new Error(rows[0].message.message); }
    catch (e) {
        rows.clear();
        if (e.message !== "original") throw new Error("catch");
    }
}`);
});

test("replace evaluates the incoming value before moving out the old place", () =>
    run(`import { replace } from "common:ownership";
export function main(): void {
    let x: int32 = 3;
    const before = replace(x, x + 4);
    if (before * 10 + x !== 37) throw new Error("order");
    let text = "x";
    const old = replace(text, text + "!");
    if (text !== "x!" || old !== "x") throw new Error("text");
}`));

test("Unknown keeps absence distinct and answers only exact questions", () =>
    run(`import { Unknown } from "common:interop";
export function main(): void {
    const text = Unknown.from("a");
    const decoded = text.asString();
    if (decoded === null || decoded !== "a" || text.asNumber<int32>() !== null) throw new Error("text");
    const number: uint64 = 9007199254740993;
    const item = Unknown.from(number);
    const exact = item.asNumber<uint64>();
    if (item.asNumber<float64>() !== null || exact === null || exact !== number) throw new Error("precision");
    const absent: Unknown | null = Unknown.from(null);
    if (absent === null || !absent.isAbsent()) throw new Error("absence");
}`));

test("a large reference retains its last field and identity through a transfer", () => {
    const fields = Array.from({ length: 257 }, (_, i) => `f${i}: int32;`).join("\n");
    const writes = Array.from({ length: 257 }, (_, i) => `this.f${i} = ${i};`).join("\n");
    run(`import { reference } from "lang:classes";
@reference class Large {
    ${fields}
    text: string;
    constructor() { ${writes} this.text = "last"; }
}
export function main(): void {
    let original = new Large();
    const next = move(original);
    if (next.f256 !== 256 || next.text !== "last") throw new Error("payload");
}`);
});

test("sibling protected returns and a direct return own the pending result on their own path", () => {
    run(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Sequence } from "lang:sequences";
import { drop } from "lang:classes";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function mark(log: Arc<Log>, d: int32): void {
    log.value.n.store(log.value.n.load() * 10 + d);
}
class Item {
    log: Arc<Log>;
    n: int32;
    constructor(log: Arc<Log>, n: int32) { this.log = log.clone(); this.n = n; }
    @drop end(this: mut<Item>): void { mark(this.log, this.n); }
}
function* steps(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("close"); }
}
function complete(log: Arc<Log>, fail: boolean): void {
    mark(log, 4);
    if (fail) throw new Error("complete");
}
function choose(log: Arc<Log>, branch: int32, fail: boolean): Item {
    if (branch === 1) {
        try { return new Item(log, 1); } finally { complete(log, fail); }
    } else if (branch === 2) {
        try { return new Item(log, 2); } finally { complete(log, fail); }
    }
    for (const value of steps()) {
        return new Item(log, value + 2);
    }
    throw new Error("missing item");
}
function trace(branch: int32, fail: boolean): int32 {
    const log = new Arc<Log>(new Log());
    try {
        const item = choose(log, branch, fail);
        mark(log, 5);
    } catch (e) {
        if (e.message === "complete") mark(log, 6);
        if (e.message === "close") mark(log, 7);
    }
    return log.value.n.load();
}
export function main(): void {
    if (trace(1, false) !== 451 || trace(2, false) !== 452) throw new Error("sibling success");
    if (trace(1, true) !== 416 || trace(2, true) !== 426) throw new Error("sibling failure");
    if (trace(3, false) !== 37) throw new Error("direct failure");
}`);
});

test("failed sequence close abandons the pending result once after cleanup", () => {
    run(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Sequence } from "lang:sequences";
import { drop } from "lang:classes";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function mark(log: Arc<Log>, d: int32): void {
    log.value.n.store(log.value.n.load() * 10 + d);
}
class Item {
    log: Arc<Log>;
    n: int32;
    constructor(log: Arc<Log>, n: int32) { this.log = log.clone(); this.n = n; }
    @drop end(this: mut<Item>): void { mark(this.log, this.n); }
}
function* steps(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("close"); }
}
function choose(log: Arc<Log>): Item {
    try {
        for (const value of steps()) {
            try { return new Item(log, value); } finally { mark(log, 2); }
        }
    } catch {}
    return new Item(log, 3);
}
export function main(): void {
    const log = new Arc<Log>(new Log());
    { const result = choose(log); }
    if (log.value.n.load() !== 213) throw new Error("release order");
}`);
});

test("replacement after suspension releases the original and replacement results once", () => {
    run(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";
async function tick(): Task<void> {}
class Item {
    log: Arc<Atomic<int32>>;
    constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); }
    @drop end(this: mut<Item>): void { this.log.value.store(this.log.value.load() + 1); }
}
async function choose(log: owned<Arc<Atomic<int32>>>): Task<Item> {
    try { return new Item(log); }
    finally {
        await tick();
        const replacement = new Item(log);
        throw new Error("replacement");
    }
}
export async function main(): Task<void> {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    let caught = false;
    try { await choose(log.clone()); }
    catch (error) { caught = error.message === "replacement"; }
    if (!caught || log.value.load() !== 2) throw new Error("replacement");
}`);
});

for (const asynchronous of [false, true]) {
    const sequence = asynchronous ? "AsyncSequence" : "Sequence";
    const prefix = asynchronous ? "async " : "";
    const loop = asynchronous ? "for await" : "for";
    test(sequence + " closes the inner finally before a finalizer error exits the loop", () => {
        const cwd = run(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { ${sequence} } from "lang:sequences";
import { drop } from "lang:classes";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function mark(log: Arc<Log>, d: int32): void {
    log.value.n.store(log.value.n.load() * 100 + d);
}
class Token {
    log: Arc<Log>;
    constructor(log: Arc<Log>) { this.log = log.clone(); }
    @drop end(this: mut<Token>): void { mark(this.log, 7); }
}
${prefix}function* untouched(Produce: owned<Token>, Interrupted: owned<int32>, CloseUnopened: owned<int32>): ${sequence}<int32> {
    mark(Produce.log, 1);
    yield Interrupted + CloseUnopened;
}
${prefix}function* steps(log: owned<Arc<Log>>, start: owned<int32>): ${sequence}<int32> {
    let n = start;
    yield 0;
    while (n <= 3) {
        try {
            try { yield n; } finally { mark(log, 20 + n); }
            mark(log, 88);
        } finally {
            mark(log, 10 + n);
            if (n === 2) {
                mark(log, 99);
                throw new Error("loop exit");
            }
            if (n === 3) throw new Error("finalizer");
        }
        n += 1;
    }
    mark(log, 99);
}
export ${prefix}function main(): ${asynchronous ? "Task<void>" : "void"} {
    const log = new Arc<Log>(new Log());
    { const lazy = untouched(new Token(log), 2, 3); }
    if (log.value.n.load() !== 7) throw new Error("unopened input");
    log.value.n.store(0);
    { const pending = steps(log.clone(), 2); }
    ${loop} (const item of steps(log.clone(), 2)) { break; }
    if (log.value.n.load() !== 0) throw new Error("unrequested item");
    try {
        ${loop} (const item of steps(log.clone(), 2)) { if (item === 2) break; }
    } catch (error) { if (error.message !== "loop exit") throw move(error); }
    if (log.value.n.load() !== 221299) throw new Error("close order");
    log.value.n.store(0);
    let caught = false;
    try {
        ${loop} (const item of steps(log.clone(), 3)) { if (item === 3) break; }
    } catch (error) { caught = error.message === "finalizer"; }
    if (!caught || log.value.n.load() !== 2313) throw new Error("close fault");
}
`);
        const code = moduleSource(cwd);
        assert.match(code, /finally\s*\{/);
        assert.match(code, /yield return [^;]+;\s*}\s*finally\s*\{/);
    });
}

test("recursive interior cells transfer their elements on the existing work stack", () => {
    const cwd = run(`import { reference, drop } from "lang:classes";
import { UnsafeCell, enclose } from "lang:cell";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Mark>): void {
        while (this.n < 0) {}
        this.n = -1;
    }
}
@reference class Chain {
    child: UnsafeCell<Chain | null>;
    mark: Mark;
    constructor(next: owned<Chain | null>, n: int32) {
        this.child = enclose(move(next));
        this.mark = new Mark(n);
    }
}
export function main(): void {
    let head: Chain | null = null;
    for (let i: int32 = 0; i < 100000; i += 1) head = new Chain(move(head), i);
}
`);
    assert.match(
        moduleSource(cwd),
        /Work<CompilerServices\.UnwindChain>\.Push\(ref pending, ref [^;]+\._child\.Value\.Leave\(\)\);/,
    );
});

test("a forwarded slice enters an activation before the first wait", () => {
    const cwd = run(`async function pause(): Task<void> {}
function readNow(data: Slice<int32>): int32 { return data[0]; }
function forward(early: Slice<int32>, late: Slice<int32>, n: int32): Task<int32> {
    return readBoth(early, late, n);
}
async function readBoth(early: Slice<int32>, late: Slice<int32>, n: int32): Task<int32> {
    if (n > 0) return await forward(early, late, n - 1);
    const first = readNow(early) + late[0];
    const last = late[1];
    await pause();
    return first + last;
}
export async function main(): Task<void> {
    const first: int32[3] = [1, 5, 2];
    const next: int32[4] = [3, 7, 11, 9];
    const answer = await forward(first.slice(1, 3), next.slice(1, 3), 2);
    if (answer !== 23) throw new Error("slice entry");
}
`);
    const code = moduleSource(cwd);
    assert.match(code, /int ReadNow\((?:scoped )?global::System\.ReadOnlySpan<int> data\)/);
    assert.match(code, /Forward\([^)]*Slice<int> early,\s+Slice<int> late,\s+int n\)/);
    assert.match(code, /ReadBoth\([^)]*Slice<int> early,\s+Slice<int> late,\s+int n\)/);
    assert.match(code, /int last = late\.At\(1U\);[^}]*await \w+\.Wait\(ref flow\);\s*return first \+ last;/);
    assert.doesNotMatch(code, /internal (?:global::System\.)?(?:ReadOnly)?Span<int> \w+;/);
});

test("a staged replacement releases the old owner before installation without another local copy", () => {
    const cwd = run(`import { drop } from "lang:classes";
import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Prize {
    log: Arc<Atomic<int32>>;
    value: int32;
    constructor(log: Arc<Atomic<int32>>, value: int32) { this.log = log.clone(); this.value = value; }
    @drop close(this: mut<Prize>): void { this.log.value.store(this.log.value.load() * 10 + this.value); }
}
function award(log: Arc<Atomic<int32>>, value: int32): Prize { return new Prize(log, value + 1); }
function score(log: Arc<Atomic<int32>>, initial: int32): int32 {
    let prize = new Prize(log, initial);
    prize = award(log, prize.value);
    return log.value.load() * 10 + prize.value;
}
export function main(): void {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    if (score(log, 4) !== 45 || log.value.load() !== 45) throw new Error("missed installation");
}`);
    const score = moduleSource(cwd).match(/int Score\([^]*?\n    \}/)?.[0];
    assert.ok(score, "missing score");
    const result = score.match(/(?:Prize|var) (\w+) = Award\(/)?.[1];
    assert.ok(result, score);
    assert.doesNotMatch(score, new RegExp(`(?:Prize|var) \\w+ = ${result};`));
    assert.match(score, new RegExp(`prize = ${result};`));
});

test("generic definitions and author names take precedence over generated owner methods", () => {
    const code = moduleSource(
        run(`class Copy {
    x: int32;
    constructor(x: int32) { this.x = x; }
}
class End {
    data: int32[];
    constructor(x: int32) { this.data = [x]; }
}
class Take {
    row: End;
    constructor(x: int32) { this.row = new End(x); }
}
class Bin<E> {
    items: E[];
    constructor() { this.items = []; }
}
function head<E>(bin: Bin<E>): borrow<E, bin> { return bin.items[0]; }
function make<E>(): Bin<E> { return new Bin<E>(); }
class Some { n: int32; constructor(n: int32) { this.n = n; } }
class None { }
class Left { }
class Right { }
class Middle { }
type Answer = Some | None | Left | Right | Middle;
function read(result: Some | None | Right | Middle): int32 {
    return is<Some>(result) ? result.n : 0;
}
function count(result: Answer): int32 {
    return is<Left>(result) ? 0 : read(result);
}
export function main(): void {
    let plain = make<int32>();
    let copies = make<Copy>();
    let takes = make<Take>();
    let ends = make<End>();
    let more = make<Some>();
    plain.items.push(1);
    copies.items.push(new Copy(2));
    takes.items.push(new Take(3));
    ends.items.push(new End(4));
    more.items.push(new Some(5));
    const total = head(plain) + head(copies).x + head(takes).row.data[0] + head(ends).data[0] + head(more).n;
    if (total !== 15 || count(new Some(7)) !== 7) throw new Error("result");
}`),
    );
    assert.match(code, /struct Copy\b/);
    assert.match(code, /struct End\b/);
    assert.match(code, /struct Take\b/);
    assert.match(code, /Take TakeStorage\(\)/);
    assert.match(code, /void EndStorage\(\)/);
    assert.match(code, /ref readonly (\w+) Head<\1, \1Items>\(/);
    assert.match(code, /struct AnswerWithoutLeft\b/);
    assert.doesNotMatch(code, /HeadCopy<|OrMore/);
});

test("adjacent calls share a handler only while the live owner set stays the same", () => {
    const code = moduleSource(
        run(`import { drop } from "lang:classes";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop close(this: mut<Mark>): void { this.n = 0; }
}
function check(n: int32, i: int32): void {
    if (n === i) throw new Error("stop");
}
function checked(n: int32, i: int32): int32 {
    check(n, i);
    return i;
}
class Table {
    indices: Mark[];
    values: Mark[];
    constructor(n: int32) {
        this.indices = [new Mark(1), new Mark(2)];
        check(n, 1);
        const second = checked(n, 2);
        check(n, second + 1);
        this.values = [new Mark(second), new Mark(4)];
        check(n, 4);
        check(n, 5);
    }
}
function build(n: int32): int32 {
    try {
        const t = new Table(n);
        return t.values[0].n + t.indices[0].n;
    } catch (error) {
        if (error.message === "stop") return -1;
        throw move(error);
    }
}
export function main(): void {
    for (let i: int32 = 1; i <= 5; i += 1) {
        if (build(i) !== -1) throw new Error("fault");
    }
    if (build(0) !== 3) throw new Error("result");
}`),
    );
    const body = code.match(/internal Table\(int n\)[^]*?\n    \}/)?.[0];
    assert.ok(body);
    assert.equal(body.match(/catch \(Fault\)/g)?.length, 2);
    assert.match(body, /Check\(n, 1\);[^}]*Checked\(n, 2\);[^}]*Check\(n,/);
    assert.match(body, /Check\(n, 4\);[^}]*Check\(n, 5\);/);
    assert.equal(body.match(/this\._indices\.End\(\)/g)?.length, 1);
    assert.equal(body.match(/ReleaseTable\.End\(ref this\)/g)?.length, 1);
});

test("a release policy respects an authored type and the field of an unconstructed list item", () => {
    const code = moduleSource(
        run(`import { drop } from "lang:classes";
class Token {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop close(this: mut<Token>): void { this.id = 0; }
}
class Ticket {
    token: Token;
    constructor(id: int32) { this.token = new Token(id); }
}
class ReleaseToken {
    item: int32;
    constructor(n: int32) { this.item = n; }
}
export function main(): void {
    const tokens: Token[] = [new Token(1)];
    const others: ReleaseToken[] = [new ReleaseToken(2)];
    const tickets: Ticket[] = [];
    if (tokens[0].id + others[0].item !== 3 || tickets.len() !== 0) throw new Error("items");
}`),
    );
    assert.match(code, /internal struct ReleaseToken\b/);
    assert.doesNotMatch(code, /readonly struct ReleaseToken : Items<Token>/);
    assert.match(code, /internal Token _token;/);
    assert.match(code, /value\._token\.Close\(\)/);
});

test("a retained arm projection keeps the owner path and ordinary reads share one arm", () => {
    const code = moduleSource(
        run(`class Rows { n: int32; constructor(n: int32) { this.n = n; } }
class Box { rows: Rows; constructor(n: int32) { this.rows = new Rows(n); } }
class Read { readonly rows: borrow<Rows, row>; constructor(row: Rows) { this.rows = row; } }
function select(box: Box | Rows): borrow<Rows, box> {
    if (is<Box>(box)) return box.rows;
    return box;
}
function count(box: Box | Rows): int32 {
    if (is<Box>(box)) return box.rows.n + box.rows.n;
    return box.n;
}
export function main(): void {
    const x = new Box(3);
    const y = new Rows(4);
    const first = new Read(select(x));
    if (first.rows.n !== 3 || select(y).n !== 4 || count(x) !== 6) throw new Error("read");
}`),
    );
    const selection = code.match(/Loan<Rows> Select\([^]*?\n    \}/)?.[0];
    assert.ok(selection);
    assert.match(selection, /box\.Place<Box>\(\)/);
    assert.doesNotMatch(selection, /ref readonly Box /);
    assert.equal(code.match(/ref readonly Box \w+ = ref box\.As<Box>\(\)/g)?.length, 1);
});
