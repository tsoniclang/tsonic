import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../../support/generated-program.mjs";

test("null is an empty loan as a result, as an input and as a kept loan", () => {
    const code = run(`// null where a loan of a class can be absent: as a result, as an input and as a kept loan.
import { Map } from "common:collections";
class Value { text: string; constructor(text: owned<string>) { this.text = move(text); } }
class Table { private fields: Map<string, Value>; constructor() { this.fields = new Map<string, Value>(); }
    put(this: mut<Table>, name: string, v: string): void { this.fields.set(name, new Value(v)); }
    object(name: string): borrow<Value | null> { if (!this.fields.containsKey(name)) { return null; } return this.fields.get(name); } }
class Origin { readonly at: uint32; readonly held: borrow<Value | null, held>; constructor(at: uint32, held: Value | null) { this.at = at; this.held = held; } }
function none(at: uint32): Origin { return new Origin(at, null); }
class Keep { readonly held: borrow<Value | null, held>; constructor(held: Value | null) { this.held = held; }
    text(): string { const h: borrow<Value | null> = this.held; return h === null ? "none" : h.text; } }
function kept(v: Value | null): Keep { return new Keep(v); }
function size(table: Table, name: string, other: Value | null): uint32 { const v = table.object(name); if (v === null) { return other === null ? 0 : 5; } return v.text === "abc" ? 3 : 1; }
export function main(): void {
    let t = new Table(); t.put("a", "abc");
    const v = new Value("zz"); const o = none(4); const p = new Origin(o.at, null); if (o.held !== null || p.held !== null || p.at !== 4) { throw new Error("origin"); }
    if (size(t, "a", null) !== 3 || size(t, "b", null) !== 0 || size(t, "b", v) !== 5) { throw new Error("size"); }
    if (kept(null).text() !== "none" || kept(v).text() !== "zz" || kept(t.object("a")).text() !== "abc" || kept(t.object("q")).text() !== "none") { throw new Error("kept"); }
}
`);
    assert.doesNotMatch(code, /Snapshot\(\(byte\)/);
});

test("optional inputs come from calls, choices, parts of results and through interface values", () => {
    run(`import type { Copy } from "lang:capabilities";
// Values that can be absent, as inputs: from a call, a choice, a field of a result, and through an interface value.
class Id implements Copy { readonly at: uint32; constructor(at: uint32) { this.at = at; } }
class Route implements Copy { readonly first: Id | null; readonly n: uint32; constructor(first: Id | null, n: uint32) { this.first = first; this.n = n; } }
interface Evidence { returns(target: string | Id, seen: Id | null): uint32; }
class Body implements Evidence { readonly n: uint32; constructor(n: uint32) { this.n = n; } returns(target: string | Id, seen: Id | null): uint32 { return (is<Id>(target) ? target.at : 50) + (seen === null ? this.n : seen.at); } }
class Graph { routes: Route[]; scope: Id | null; constructor(routes: owned<Route[]>, scope: Id | null) { this.routes = move(routes); this.scope = scope; }
    route(i: uint32): Route { return this.routes[i]; }
    near(own: Id | null): uint32 { return at(own ?? this.scope); }
    first(i: uint32): uint32 { return at(this.route(i).first); } }
function at(id: Id | null): uint32 { return id === null ? 0 : id.at; }
function find(n: uint32): Id | null { return n === 0 ? null : new Id(n); }
function ask(e: Evidence, n: uint32): uint32 { const f = find(n); return e.returns(new Id(1), find(n)) + e.returns("x", f); }
function told(v: string | Id | null): uint32 { if (is<string>(v)) { return 1; } return at(v); }
function pick(flag: boolean, a: Id | null, b: Id): uint32 { return at(flag ? a : b); }
export function main(): void {
    const g = new Graph([new Route(new Id(4), 1), new Route(null, 2)], new Id(9));
    if (g.near(null) !== 9 || g.near(new Id(2)) !== 2 || g.first(0) !== 4 || g.first(1) !== 0) { throw new Error("graph"); }
    if (ask(new Body(7), 0) !== 1 + 7 + 50 + 7 || ask(new Body(7), 3) !== 4 + 53) { throw new Error("ask"); }
    if (told("a") !== 1 || told(null) !== 0 || told(new Id(6)) !== 6 || pick(true, null, new Id(1)) !== 0 || pick(false, null, new Id(1)) !== 1) { throw new Error("told"); }
}
`);
});

test("what remains of a union after a test is taken whole", () => {
    run(`// A list or a refusal or nothing: what remains after the test is taken whole.
class Refused { readonly why: string; constructor(why: string) { this.why = why; } }
class Body { names: string[]; constructor(names: owned<string[]>) { this.names = move(names); } }
function translate(n: uint32): Body[] | Refused | null { if (n === 0) { return null; } if (n === 1) { return new Refused("one"); } return [new Body(["a"]), new Body(["b", "c"])]; }
class Out { bodies: Body[] | null; constructor(bodies: owned<Body[] | null>) { this.bodies = move(bodies); } }
function run(n: uint32): Out | Refused {
    let translated = translate(n);
    if (is<Refused>(translated)) { return move(translated); }
    let out = new Out(move(translated));
    return move(out);
}
function other(n: uint32): uint32 { let t = translate(n); if (is<Refused>(t)) { return 0; } if (t === null) { return 0; } return t.len(); }
export function main(): void {
    const a = run(2); if (is<Refused>(a)) { throw new Error("a"); } const b: borrow<Body[] | null> = a.bodies; if (b === null || b.len() !== 2) { throw new Error("b"); }
    const c = run(0); if (is<Refused>(c) || c.bodies !== null || !is<Refused>(run(1))) { throw new Error("c"); }
    if (other(2) !== 2 || other(1) !== 0 || other(0) !== 0) { throw new Error("other"); }
}
`);
});

test("the place of a present value can be lent from a read-only owner and from a branch", () => {
    run(`// Places of values that can be absent: a part of a read-only owner, a value made in one branch, and a loan that is kept.
class Rule { readonly names: string[]; readonly n: uint32; constructor(names: owned<string[]>, n: uint32) { this.names = move(names); this.n = n; } }
class Rules { readonly receiver: Rule | null; readonly inputs: Rule[]; constructor(receiver: owned<Rule | null>, inputs: owned<Rule[]>) { this.receiver = move(receiver); this.inputs = move(inputs); }
    input(at: owned<uint32>): borrow<Rule> { if (this.receiver === null) { return this.inputs[at]; } return at === 0 ? this.receiver : this.inputs[at - 1]; } }
class Choice<A, B> { readonly left: origins<A | null, left>; readonly right: origins<B | null, right>; constructor(left: owned<A | null>, right: owned<B | null>) { this.left = move(left); this.right = move(right); } }
function rightOf<A, B>(c: Choice<A, B>): borrow<B, c> { const r: borrow<B | null> = c.right; if (r === null) { throw new Error("right"); } return r; }
function made(n: uint32): Rule { return new Rule([\`r\${n}\`], n); }
function count(r: Rule | null): uint32 { return r === null ? 0 : r.n + r.names.len(); }
function branch(flag: boolean, n: uint32): uint32 { const kept = flag ? made(n) : null; return count(kept) + count(flag ? made(n) : null); }
class Replay { readonly facts: borrow<Rule | null, facts>; readonly other: borrow<Rule | null, other>; constructor(facts: Rule | null, other: Rule | null) { this.facts = facts; this.other = other; }
    run(): uint32 { return count(this.facts) * 10 + count(this.other); } }
function replay(facts: Rule | null, other: Rule | null): uint32 { const check = new Replay(facts, other); return check.run(); }
function checked(n: uint32): Rule { if (n > 90) { throw new Error("n"); } return made(n); }
function validate(closed: Rule, narrow: boolean, n: uint32): uint32 { const conditions = checked(n); return replay(narrow ? closed : null, narrow ? conditions : null); }
export function main(): void {
    const a = new Rules(made(3), [made(4), made(5)]); const b = new Rules(null, [made(4)]);
    if (a.input(0).n !== 3 || a.input(2).n !== 5 || b.input(0).n !== 4) { throw new Error("input"); }
    const c = new Choice<Rule, string>(null, "r"); const d = new Choice<string, Rule>("l", made(8));
    if (rightOf<Rule, string>(c) !== "r" || rightOf<string, Rule>(d).n !== 8) { throw new Error("right"); }
    if (branch(true, 2) !== 6 || branch(false, 2) !== 0) { throw new Error("branch"); }
    if (validate(a.input(0), true, 1) !== 42 || validate(a.input(0), false, 1) !== 0) { throw new Error("validate"); }
}
`);
});

test("a guard of T | null gives the place in the form of its owner", () => {
    run(`// A place to write inside a guard of T | null, and a conversion to a parameter.
import { Mutex } from "common:mutex";
type Magnitude = uint32 | uint64;
class End { readonly fd: int32; constructor(fd: int32) { this.fd = fd; } }
function digit<I extends Magnitude>(code: uint32): I { return I(code - 48); }
class Port { handle: Mutex<End | null>; constructor(end: owned<End | null>) { this.handle = new Mutex<End | null>(move(end)); } }
function put(port: Port, fd: int32): void { let guard = port.handle.lock(); guard.value = new End(fd); }
function clear(port: Port): void { let guard = port.handle.lock(); guard.value = null; }
function read(port: Port): int32 { let guard = port.handle.lock(); const h = guard.value; return h === null ? -1 : h.fd; }
export function main(): void {
    if (digit<uint64>(53) !== 5 || digit<uint32>(57) !== 9) { throw new Error("digit"); }
    const port = new Port(null); if (read(port) !== -1) { throw new Error("none"); }
    put(port, 7); if (read(port) !== 7) { throw new Error("put"); } clear(port); if (read(port) !== -1) { throw new Error("clear"); }
}
`);
});

test("a constructor stores a loan that can be absent and then tests it", () => {
    const code =
        run(`export class Row { readonly n: int32; constructor(n: int32) { this.n = n; } size(): int32 { return this.n; } }
export class Rows { readonly rows: Row[]; constructor(rows: owned<Row[]>) { this.rows = move(rows); }
    find(n: int32): borrow<Row | null, this> { for (let i: uint32 = 0; i < this.rows.len(); i += 1) { if (this.rows[i].n === n) { return this.rows[i]; } } return null; } }
export class Parts { readonly count: int32; private readonly row: borrow<Row | null, rows>;
    constructor(rows: Rows, n: int32) { const row: borrow<Row | null> = rows.find(n); this.row = row; if (row !== null) { this.count = row.size(); } else { this.count = -1; } }
    kept(): int32 { const row: borrow<Row | null> = this.row; return row === null ? 0 : row.n; } }
export function main(): void { const rows = new Rows([new Row(1), new Row(2)]); const a = new Parts(rows, 2); const b = new Parts(rows, 5);
    if (a.count !== 2 || b.count !== -1 || a.kept() !== 2 || b.kept() !== 0) { throw new Error("absent"); } }`);
    assert.match(code, /Absent\.Is\(in row\.OrAbsent\(\)\)/);
});
