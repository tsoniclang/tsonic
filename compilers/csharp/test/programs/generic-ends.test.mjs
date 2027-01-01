import assert from "node:assert/strict";
import test from "node:test";
import { run } from "../support/generated-program.mjs";

// How often a struct of that name is declared.
function structs(code, name) {
    return [...code.matchAll(new RegExp(`\\bstruct ${name}(?:_\\d+)?(?=[<\\s:])`, "g"))].length;
}

test("a recursive generic struct ends a long chain in steps", () => {
    const code = run(`import { Map } from "common:collections";
class Counted {
    readonly id: uint32;
    constructor(id: uint32) { this.id = id; }
}
class Node<T> {
    value: T;
    next: Node<T>[] | null;
    constructor(value: owned<T>) { this.value = move(value); this.next = null; }
}
class Tree<T> {
    value: T;
    kids: Tree<T>[];
    constructor(value: owned<T>) { this.value = move(value); this.kids = []; }
}
class Scope {
    name: string;
    children: Map<string, Scope>;
    constructor(name: string) { this.name = name; this.children = new Map<string, Scope>(); }
}
function chain(n: uint32): Node<uint32> {
    let top = new Node<uint32>(0);
    for (let i: uint32 = 1; i < n; i += 1) { let above = new Node<uint32>(i); above.next = [move(top)]; top = move(above); }
    return move(top);
}
export function main(): void {
    const long = chain(200000);
    if (long.value !== 199999) throw new Error("chain");
    let words = new Node<string>("a"); words.next = [new Node<string>("b")];
    const rest: borrow<Node<string>[] | null> = words.next; if (rest === null || rest[0].value !== "b") throw new Error("words");
    let root = new Tree<Counted>(new Counted(1));
    root.kids.push(new Tree<Counted>(new Counted(2)));
    root.kids[0].kids.push(new Tree<Counted>(new Counted(3)));
    if (root.kids[0].kids[0].value.id !== 3) throw new Error("tree");
    let scope = new Scope("outer");
    scope.children.set("inner", new Scope("inner"));
    if (scope.children["inner"].name !== "inner") throw new Error("scope");
}`);
    assert.equal(structs(code, "Node"), 1);
    assert.equal(structs(code, "Tree"), 1);
    assert.match(code, /ListStep</);
});

test("a generic class with one shared object has one struct and ends through its handle", () => {
    const code = run(`import { reference } from "lang:classes";
import { move } from "lang:ownership";
@reference class Node<T> {
    next: Node<T> | null;
    value: T;
    constructor(next: owned<Node<T> | null>, value: owned<T>) { this.next = move(next); this.value = move(value); }
    last(): borrow<T, this> { return this.value; }
}
class Holder<T> { node: Node<T>; constructor(node: owned<Node<T>>) { this.node = move(node); } }
export function main(): void {
    let head: Node<string> | null = null;
    for (let i: int32 = 0; i < 1000; i += 1) head = new Node<string>(move(head), \`n\${i}\`);
    const other = new Holder<int32>(new Node<int32>(null, 7));
    if (head === null || head.last() !== "n999" || other.node.last() !== 7) throw new Error("chain");
}`);
    assert.equal(structs(code, "Node"), 1);
    assert.match(code, /OwnedItems<Node</);
});

test("a long chain of shared objects ends in steps", () => {
    const code = run(`import { reference } from "lang:classes";
import { move } from "lang:ownership";
@reference class Node<T> {
    value: T; next: Node<T> | null;
    constructor(value: owned<T>, next: owned<Node<T> | null>) { this.value = move(value); this.next = move(next); }
}
export function main(): void {
    {
        let head: Node<string[]> | null = null;
        for (let i: int32 = 0; i < 200000; i += 1) head = new Node<string[]>(["a"], move(head));
        let other = new Node<int32>(1, null);
        if (head === null || head.value.len() !== 1 || other.value !== 1) throw new Error("value");
    }
}`);
    assert.equal(structs(code, "Node"), 1);
});

test("a cleanup with a body for each application leaves one struct", () => {
    const code = run(`import { drop } from "lang:classes";
import { move } from "lang:ownership";
async function later(n: owned<int32>): Task<int32> { return n; }
class Waiting<T> {
    value: T; work: Task<int32>;
    constructor(value: owned<T>, work: owned<Task<int32>>) { this.value = move(value); this.work = move(work); }
}
class Guard<T extends int32 | int64> {
    value: T;
    constructor(value: T) { this.value = value; }
    @drop close(this: mut<Guard<T>>): void { if (this.value > 1) { this.value -= 1; } }
}
class Pair<T> { a: Guard<int32>; b: T; constructor(a: owned<Guard<int32>>, b: owned<T>) { this.a = move(a); this.b = move(b); } }
export async function main(): Task<void> {
    const a = new Waiting<string>("x", later(4));
    const b = new Waiting<int32>(3, later(5));
    const c = new Guard<int32>(3);
    const d = new Guard<int64>(4);
    const e = new Pair<string>(new Guard<int32>(9), "p");
    if (a.value !== "x" || b.value !== 3 || c.value !== 3 || d.value !== 4 || e.b !== "p" || e.a.value !== 9) throw new Error("values");
}`);
    assert.equal(structs(code, "Guard"), 1);
    assert.match(code, /EndHook<Guard</);
});

test("the value of a map can have a null or alternatives of its own", () => {
    const code = run(`import { Map } from "common:collections";
class Counter { n: int32; constructor(n: int32) { this.n = n; } }
export function main(): void {
    let b = new Map<string, string | Counter>();
    b.set("t", "text"); b.set("c", new Counter(3));
    const t = b.get("t"); const c = b.get("c"); const n = b.get("n");
    if (t === null || !is<string>(t) || t !== "text") throw new Error("text");
    if (c === null || !is<Counter>(c) || c.n !== 3 || n !== null) throw new Error("union");
}`);
    assert.equal(structs(code, "Map"), 1);
});

test("a struct whose name the runtime has too keeps its members", () => {
    const code = run(`import { Map } from "common:collections";
class Maybe { n: int32; constructor(n: int32) { this.n = n; } }
class Owner<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } read(): borrow<T, this> { return this.value; } }
class Entry { readonly list: string[]; constructor(text: string) { this.list = [text]; } size(): uint32 { return this.list.len(); } }
export function main(): void {
    let rows = new Map<string, Entry>();
    rows.set("a", new Entry("x"));
    const first = new Owner<Maybe>(new Maybe(4));
    const second = new Owner<Entry>(new Entry("y"));
    const maybe: Entry | null = rows.remove("a");
    if (first.read().n !== 4 || second.read().size() !== 1 || maybe === null || maybe.size() !== 1) throw new Error("names");
}`);
    assert.equal(structs(code, "Map"), 1);
});

test("a value inside of an optional field ends once", () => {
    run(`import { Rc } from "common:rc";
import { Cell } from "common:cell";
import { drop } from "lang:classes";
import { move } from "lang:ownership";
class Owned {
    next: Rc<Owned> | null; ends: Rc<Cell<int32>>;
    constructor(next: owned<Rc<Owned> | null>, ends: owned<Rc<Cell<int32>>>) { this.next = move(next); this.ends = move(ends); }
    @drop end(this: mut<Owned>): void { this.ends.value.set(this.ends.value.get() + 1); }
}
export function main(): void {
    const ends = new Rc<Cell<int32>>(new Cell<int32>(0));
    {
        let owner = new Rc<Owned>(new Owned(null, ends.clone()));
        for (let i: int32 = 0; i < 20; i += 1) owner = new Rc<Owned>(new Owned(move(owner), ends.clone()));
        const other = owner.clone();
    }
    if (ends.value.get() !== 21) throw new Error(\`ends \${ends.value.get()}\`);
}`);
});

// The cleanup of a task and of a function value runs on the executor of the body that ends the generic value.
test("generic structs hand the executor to the values that need it for their end", () => {
    const code = run(`import { Map } from "common:collections";
import { Rc } from "common:rc";
import { Cell } from "common:cell";
import { drop } from "lang:classes";
import { move } from "lang:ownership";
async function later(n: int32, ends: owned<Rc<Cell<int32>>>): Task<int32> {
    try { return n; } finally { ends.value.set(ends.value.get() + 1); }
}
class Mark {
    ends: Rc<Cell<int32>>;
    constructor(ends: owned<Rc<Cell<int32>>>) { this.ends = move(ends); }
    @drop end(this: mut<Mark>): void { this.ends.value.set(this.ends.value.get() + 10); }
}
class Job { mark: Mark; work: Task<int32>; constructor(mark: owned<Mark>, work: owned<Task<int32>>) { this.mark = move(mark); this.work = move(work); } }
class Waiting<T> {
    value: origins<T, value>; more: origins<T[], value | other>; other: origins<T | null, other>; work: Task<int32>;
    constructor(value: owned<T>, other: owned<T | null>, work: owned<Task<int32>>) {
        this.value = move(value); this.more = []; this.other = move(other); this.work = move(work);
    }
}
class Station { state: Waiting<Job>; constructor(state: owned<Waiting<Job>>) { this.state = move(state); } }
function job(ends: Rc<Cell<int32>>, n: int32): Job { return new Job(new Mark(ends.clone()), later(n, ends.clone())); }
async function use(ends: owned<Rc<Cell<int32>>>): Task<void> {
    const text = new Waiting<string>("x", null, later(1, ends.clone()));
    let jobs = new Waiting<Job>(job(ends, 2), job(ends, 3), later(4, ends.clone()));
    jobs.more.push(job(ends, 5));
    let table = new Map<int32, Waiting<Job>>();
    table.set(1, new Waiting<Job>(job(ends, 6), null, later(7, ends.clone())));
    const station = new Rc<Station>(new Station(new Waiting<Job>(job(ends, 8), null, later(9, ends.clone()))));
    if (text.value !== "x" || jobs.more.len() !== 1 || table.len() !== 1) throw new Error("values");
}
export async function main(): Task<void> {
    const ends = new Rc<Cell<int32>>(new Cell<int32>(0));
    await use(ends.clone());
    if (ends.value.get() !== 59) throw new Error(\`ends \${ends.value.get()}\`);
}`);
    assert.equal(structs(code, "Waiting"), 1);
});

test("a body that stores a loan gives its callers a second form through every call between them", () => {
    const code = run(`class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
class Holder { at: borrow<int32, at>; constructor(at: int32) { this.at = at; } }
function leaf<T>(box: Box<T>): borrow<T, box> { return box.item; }
function measure<T>(box: Box<T>, n: int32): int32 { return seen(leaf(box)) + n; }
function outer<T>(box: Box<T>, n: int32): int32 { return measure(box, n) + 1; }
function last<T>(box: Box<T>, n: int32): int32 { return outer(box, n) * 2; }
function seen<T>(item: T): int32 { return 1; }
export function main(): void {
    const number = new Box<int32>(7);
    const text = new Box<string>("x");
    const holder = new Holder(leaf(number));
    if (holder.at !== 7 || leaf(text) !== "x") throw new Error("leaf");
    if (last(number, 1) !== 6 || last(text, 2) !== 8) throw new Error("last");
}`);
    for (const name of ["Leaf", "Measure", "Outer", "Last"]) {
        assert.equal([...code.matchAll(new RegExp(`static [^(]* ${name}(?:Loan)?<`, "g"))].length, 2, name);
    }
    assert.equal([...code.matchAll(/static [^(]* Seen(?:Loan)?</g)].length, 1);
    assert.doesNotMatch(code, /new Cell<int>\(LeafLoan/);
});
