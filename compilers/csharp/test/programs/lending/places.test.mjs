import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("a loan keeps the value that a call made for it", () => {
    run(`class Rows { private rows: uint32[]; constructor(n: uint32) { this.rows = []; for (let i: uint32 = 0; i < n; i += 1) { this.rows.push(i); } } count(): uint32 { return this.rows.len(); } }
class Headers { readonly rows: borrow<Rows, rows>; readonly more: borrow<Rows, more>; constructor(rows: Rows, more: Rows) { this.rows = rows; this.more = more; } }
class Tasks { private rows: Rows; private more: Rows; constructor() { this.rows = new Rows(2); this.more = new Rows(3); }
    view(this: mut<Tasks>): origins<Headers, this> { return new Headers(this.rows, this.more); } }
class Reports { found: uint32; constructor() { this.found = 0; } }
class Binds { n: uint32; constructor(n: uint32) { this.n = n; } }
class Look { readonly headers: borrow<Headers, headers>; constructor(headers: Headers) { this.headers = headers; } sum(): uint32 { return this.headers.rows.count() + this.headers.more.count(); } }
function accepts(b: Binds, headers: Headers, n: uint32, reports: mut<Reports>): boolean { const look = new Look(headers); reports.found += look.sum() + b.n + n; return reports.found < 20; }
class Work { done: uint32; constructor() { this.done = 0; }
    explain(this: mut<Work>, b: Binds, headers: Headers, n: uint32, before: uint32, reports: mut<Reports>): void { const look = new Look(headers); this.done += look.sum() - 3 + before; reports.found += 100; }
    drain(this: mut<Work>, b: Binds, tasks: mut<Tasks>, reports: mut<Reports>): boolean { let n: uint32 = 0; while (true) { const before = reports.found; n += 1;
        if (!accepts(b, tasks.view(), n, reports)) { this.explain(b, tasks.view(), n, before, reports); return false; } if (n === 9) { return true; } } } }
export function main(): void {
    const b = new Binds(1); let t = new Tasks(); let r = new Reports(); let w = new Work();
    if (w.drain(b, t, r) || r.found !== 124 || w.done !== 17) { throw new Error(\`\${r.found} \${w.done}\`); }
}
`);
});

test("a guard of T | null stores and exchanges the nullable value", () => {
    run(`import { Mutex } from "common:mutex";
import { replace } from "lang:storage";
class Handle { private value: Mutex<string | null>; constructor() { this.value = new Mutex<string | null>(null); }
    set(text: owned<string>): void { let guard = this.value.lock(); guard.value = text; }
    take(): string | null { let end: string | null = null; { let guard = this.value.lock(); end = replace(guard.value, null); } return end; }
    empty(): boolean { const guard = this.value.lock(); return guard.value === null; } }
export function main(): void {
    const h = new Handle(); if (!h.empty()) { throw new Error("a"); } h.set("x"); if (h.empty() || (h.take() ?? "-") !== "x" || (h.take() ?? "-") !== "-") { throw new Error("b"); }
}
`);
});

test("a field that is always null is lent as an empty loan", () => {
    run(`class Promised { send: boolean; names: string[]; constructor(send: boolean) { this.send = send; this.names = ["p"]; } }
class Bounds { private readonly absent: null; private readonly trusted: Promised[]; constructor() { this.absent = null; this.trusted = [new Promised(true)]; }
    promise(at: uint32 | null): borrow<Promised | null, this> { if (at === null) { return this.absent; } const row = at; if (row >= this.trusted.len()) { return this.absent; } return this.trusted[row]; } }
class Kept { readonly held: borrow<Promised | null, held>; constructor(held: Promised | null) { this.held = held; } }
function keep(b: Bounds, at: uint32 | null): origins<Kept, b> { return new Kept(b.promise(at)); }
function count(k: Kept): uint32 { return k.held === null ? 0 : k.held.names.len(); }
export function main(): void {
    const b = new Bounds(); if (count(keep(b, null)) !== 0 || count(keep(b, 4)) !== 0 || count(keep(b, 0)) !== 1) { throw new Error("promise"); }
    const p = b.promise(0); if (p === null || !p.send) { throw new Error("read"); }
}
`);
});

test("a reference from a local lives in the block that needs it, and a returned one leaves the function", () => {
    const code = run(`import { Map } from "common:collections";
import { drop } from "lang:classes";
class Row { n: uint32; names: string[]; constructor(n: uint32) { this.n = n; this.names = []; } }
class Index { private readonly rows: Row[]; private at: uint32; constructor() { this.rows = [new Row(1), new Row(2)]; this.at = 0; }
    next(this: mut<Index>): borrow<Row | null, this> { if (this.at === this.rows.len()) { return null; } this.at += 1; if (this.at > 100) { throw new Error("much"); } return this.rows[this.at - 1]; } }
class Held { names: string[]; constructor() { this.names = ["a"]; } @drop private close(this: mut<Held>): void { this.names.push("z"); } }
function need(ok: boolean): void { if (!ok) { throw new Error("need"); } }
function walk(limit: uint32): Held { let held = new Held(); let index = new Index(); while (true) { const step = index.next(); need(limit !== 77); if (step === null) { break; } held.names.push("n"); if (step.n === limit) { return new Held(); } } return move(held); }
function find(m: Map<string, Row>, key: string): Held { let held = new Held(); let seen = new Map<string, Row>(); seen.set("q", new Row(5)); const a = seen[key]; need(a.n === 5); held.names.push("b"); return move(held); }
class Shop { rows: Row[]; constructor() { this.rows = [new Row(3)]; } row(at: uint32): borrow<Row, this> { if (at > 9) { throw new Error("at"); } return this.rows[at]; } }
function put(held: owned<Held>): void { need(held.names.len() === 1); }
function shop(s: Shop, at: uint32): borrow<Row, s> { let held = new Held(); const r = s.row(at); need(held.names.len() === 1); put(move(held)); return r; }
export function main(): void { const s = new Shop(); if (shop(s, 0).n !== 3) { throw new Error("shop"); } let m = new Map<string, Row>(); if (walk(9).names.len() !== 3 || walk(2).names.len() !== 1 || find(m, "q").names.len() !== 2) { throw new Error("walk"); } }
`);
    assert.match(code, /scoped ref readonly Row/);
});

test("an optional input reaches an interface value without a conversion", () => {
    const code = run(`import type { Copy } from "lang:capabilities";
class Id { readonly at: uint32; constructor(at: uint32) { this.at = at; } }
class Other implements Copy { readonly at: uint32; constructor(at: uint32) { this.at = at; } }
interface Evidence { placing(outer: Other, seen: Other | null): uint32; }
class Real implements Evidence { k: uint32; constructor(k: uint32) { this.k = k; } placing(outer: Other, seen: Other | null): uint32 { return outer.at + (seen === null ? this.k : seen.at); } }
function ask(e: Evidence, outer: Other, seen: Other | null): uint32 { return e.placing(outer, seen); }
export function main(): void { const r = new Real(50); if (ask(r, new Other(1), null) !== 51 || ask(r, new Other(1), new Other(3)) !== 4) { throw new Error("placing"); } }
`);
    assert.doesNotMatch(code, /Maybe\.Place\(in /);
});

test("an optional interface value is lent by value", () => {
    run(`interface Facts { n(): uint32; }
class Real implements Facts { k: uint32; names: string[]; constructor(k: uint32) { this.k = k; this.names = []; } n(): uint32 { return this.k; } }
class Replay { readonly facts: borrow<Facts | null, facts>; readonly more: borrow<Facts | null, more>; constructor(facts: Facts | null, more: Facts | null) { this.facts = facts; this.more = more; }
    run(): uint32 { return (this.facts === null ? 0 : this.facts.n()) + (this.more === null ? 0 : 10 * this.more.n()); } }
class Duties { k: uint32; constructor(k: uint32) { this.k = k; }
    replay(facts: Facts | null, more: Facts | null): uint32 { const check = new Replay(facts, more); return check.run() + this.k; } }
function cover(narrow: boolean, closed: Facts, more: Facts): uint32 { const d = new Duties(100); return d.replay(narrow ? closed : null, narrow ? more : null); }
function direct(d: Duties, f: Facts | null): uint32 { return d.replay(f, null); }
export function main(): void { if (cover(true, new Real(1), new Real(2)) !== 121 || cover(false, new Real(1), new Real(2)) !== 100 || direct(new Duties(0), new Real(7)) !== 7) { throw new Error("cover"); } }
`);
});

test("a call lends parts of its result to the next one", () => {
    run(`class Rows { private rows: uint32[]; constructor(n: uint32) { this.rows = []; for (let i: uint32 = 0; i < n; i += 1) { this.rows.push(i); } } count(): uint32 { return this.rows.len(); } }
class Headers { readonly rows: borrow<Rows, rows>; readonly more: borrow<Rows, more>; constructor(rows: Rows, more: Rows) { this.rows = rows; this.more = more; } }
class Tasks { private rows: Rows; private more: Rows; constructor() { this.rows = new Rows(2); this.more = new Rows(3); }
    view(this: mut<Tasks>): origins<Headers, this> { return new Headers(this.rows, this.more); } }
class Reports { found: uint32; constructor() { this.found = 0; } }
interface Binds { n(): uint32; }
class Real implements Binds { k: uint32; names: string[]; constructor(k: uint32) { this.k = k; this.names = []; } n(): uint32 { return this.k; } }
function accepts(b: Binds, headers: Headers, n: uint32, reports: mut<Reports>): boolean { reports.found += headers.rows.count() + headers.more.count() + b.n() + n; return reports.found < 20; }
class Work { done: uint32; constructor() { this.done = 0; }
    explain(this: mut<Work>, b: Binds, headers: Headers, n: uint32, before: uint32, reports: mut<Reports>): void { this.done += headers.rows.count() + before; reports.found += 100; }
    drain(this: mut<Work>, b: Binds, tasks: mut<Tasks>, reports: mut<Reports>): boolean { let n: uint32 = 0; while (true) { const before = reports.found; n += 1;
        if (!accepts(b, tasks.view(), n, reports)) { this.explain(b, tasks.view(), n, before, reports); return false; } if (n === 9) { return true; } } } }
export function main(): void {
    const b = new Real(1); let t = new Tasks(); let r = new Reports(); let w = new Work();
    if (w.drain(b, t, r) || r.found !== 124 || w.done !== 17) { throw new Error(\`\${r.found} \${w.done}\`); }
}
`);
});

test("a choice between two places keeps the reference that one side got from a protected call", () => {
    run(`class Row { n: uint32; names: string[]; constructor(n: uint32) { this.n = n; this.names = []; } }
class Shop { rows: Row[]; constructor() { this.rows = [new Row(3), new Row(4)]; } row(at: uint32): borrow<Row, this> { if (at > 9) { throw new Error("at"); } return this.rows[at]; } }
import { drop } from "lang:classes";
class Close { names: string[]; constructor() { this.names = ["c"]; } @drop private close(this: mut<Close>): void { this.names.push("z"); } }
function need(ok: boolean): void { if (!ok) { throw new Error("need"); } }
function read(s: Shop, at: uint32): uint32 { let close = new Close(); need(at !== 77); const row: borrow<Row | null> = at === 0 ? null : s.row(at - 1); let n: uint32 = close.names.len(); if (row !== null) { n += row.n; } return n; }
function own(at: uint32): uint32 { let close = new Close(); let sum: uint32 = 0; for (let i: uint32 = 0; i < 2; i += 1) { const s = new Shop(); need(at !== 77); const row: borrow<Row | null> = at === 0 ? null : s.row(at - 1); sum += close.names.len(); if (row !== null) { sum += row.n; } } return sum; }
function either(a: Shop, b: Shop, at: uint32): uint32 { let close = new Close(); const row: borrow<Row> = at === 0 ? a.row(0) : b.row(1); need(at !== 77); return row.n + close.names.len(); }
function deep(a: Shop, at: uint32): borrow<Row | null, a> { let close = new Close(); need(close.names.len() === 1); const row: borrow<Row | null> = at === 0 ? null : a.row(at - 1); return row; }
export function main(): void {
    const s = new Shop(); const d = deep(s, 2);
    if (read(s, 0) !== 1 || read(s, 2) !== 5 || own(0) !== 2 || own(1) !== 8 || either(s, s, 0) !== 4 || either(s, s, 1) !== 5 || d === null || d.n !== 4) { throw new Error(\`\${read(s, 0)} \${read(s, 2)} \${own(0)} \${own(1)}\`); }
}
`);
});

test("a protected scope still installs a replacement before the next read", () => {
    run(`class Group {
    items: int32[];
    constructor(value: int32) { this.items = [value]; }
}
function add(group: Group, next: Group): Group {
    return new Group(group.items[0] + next.items[0]);
}
function value(change: boolean): int32 {
    let group = new Group(13);
    if (change) {
        group = add(group, new Group(5));
    }
    const saved = group.items[0];
    group = add(group, new Group(2));
    return saved + group.items[0];
}
export function main(): void {
    if (value(true) !== 38 || value(false) !== 28) throw new Error("missed replacement");
}`);
});
