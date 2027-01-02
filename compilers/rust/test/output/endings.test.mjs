import assert from "node:assert/strict";
import test from "node:test";
import { runClient } from "../support/build.mjs";
import { runProgram } from "../support/program.mjs";
import { emit } from "./source.mjs";

test("plain recursive storage ends iteratively on return and failure in debug Rust", () => {
    const { project, diagnostic } = emit(`
class Link {
    readonly items: Link[];
    constructor(items: owned<Link[]>) { this.items = move(items); }
}
function chain(count: int32): Link {
    let value = new Link([]);
    for (let i = 1; i < count; i += 1) value = new Link([move(value)]);
    return move(value);
}
export function run(count: int32, fail: boolean): int32 {
    const top = chain(count);
    const others = [chain(count)];
    if (fail) throw new Error("failed");
    return 7;
}`);
    assert.equal(diagnostic, null);
    const types = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(types, /impl Drop for Link/);
    assert.match(types, /let mut pending = std::mem::take\(&mut self\.items\)/);
    assert.match(types, /pending\.pop\(\)/);
    assert.match(types, /pending\.append\(&mut node\.items\)/);
    assert.doesNotMatch(types, /unsafe impl tsonic_runtime::Step|release_steps/);
    const module = project.files.find(file => file.path === "app/main.rs");
    const run = module.text.match(/pub fn run\([^]*?\n\}/)[0];
    assert.doesNotMatch(run, /\bRelease::release\(|Err\(ts0_error\) =>/);
    runClient(
        project,
        `
fn main() {
    assert_eq!(library::run(50000, false).unwrap(), 7);
    assert_eq!(library::run(50000, true).unwrap_err().message(), "failed");
}`,
    );
});

const pending = `
use tsonic_runtime::{Owned, TryRelease, task::{started, Task}, native_future, fault};
use std::{cell::RefCell, rc::Rc};
fn pending(ends: &Rc<RefCell<Vec<i32>>>, n: i32, fail: bool) -> Owned<Task<i32>> {
    let ends = ends.clone();
    let wait = native_future(std::future::pending::<i32>(), move |_| {
        ends.borrow_mut().push(n);
        if !fail { return Ok(()); }
        if n == 0 { Err(fault::Failure::new("The index is out of range", "first")) } else { Err(fault::Failure::new("The end is before the start", "other")) }
    });
    Owned::new(started(wait, |_| Ok(())).unwrap(), TryRelease::try_release)
}`;

test("one release per owner on the common suffix of a fallible exit", context => {
    for (const count of [10, 20, 40]) {
        const ids = Array.from({ length: count }, (_, i) => i);
        const args = ids.map(i => `item${i}: owned<Task<int32>>`).join(", ");
        const { project, diagnostic } = emit(`export function run(${args}): void {}`);
        assert.equal(diagnostic, null);
        const code = project.files.find(f => f.path === "app/main.rs").text;
        const ends = code.match(/TryRelease::try_release\(/g)?.length ?? 0;
        context.diagnostic(`${count} owners, ${ends} releases, ${code.split("\n").length} lines`);
        assert.equal(ends, count);
        if (count === 40) {
            runClient(
                project,
                pending +
                    `
fn main() {
    library::case_driver::finish(async {
        let ends = Rc::new(RefCell::new(Vec::new()));
        let result = library::run(${ids.map(i => `pending(&ends, ${i}, true)`).join(", ")});
        assert_eq!(result.unwrap_err().place(), "first");
        assert_eq!(*ends.borrow(), (0..40).rev().collect::<Vec<_>>());
        Ok(())
    }).unwrap();
}`,
            );
        }
    }
});

test("a saved failure reaches the checked handler after every later end", () => {
    const { project, diagnostic } = emit(`
export function run(a: owned<Task<int32>>, b: owned<Task<int32>>, fail: boolean): string {
    try {
        const first = move(a);
        const second = move(b);
        if (fail) throw new Error("body");
    } catch (e) { return e.message; }
    return "ok";
}`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        pending +
            `
fn main() {
    library::case_driver::finish(async {
        let first = fault::Failure::new("The index is out of range", "first");
        let second = fault::Failure::new("The end is before the start", "other");
        for fail in [true, false] {
            for (a, b) in [(true, true), (false, true), (true, false), (false, false)] {
                let ends = Rc::new(RefCell::new(Vec::new()));
                let text = library::run(pending(&ends, 0, a), pending(&ends, 1, b), fail);
                let expected = if a { first.message() } else if b { second.message() }
                    else if fail { "body" } else { "ok" };
                assert_eq!(text.as_str(), expected);
                assert_eq!(*ends.borrow(), [1, 0]);
            }
        }
        Ok(())
    }).unwrap();
}`,
    );
});

test("union arms and outer records release recursive storage through plain fields", () => {
    const { project, diagnostic } = emit(`
class Link {
    readonly items: Link[];
    constructor(items: owned<Link[]>) { this.items = move(items); }
}
class Wrap {
    readonly head: Link;
    constructor(head: owned<Link>) { this.head = move(head); }
}
function chain(count: int32): Link {
    let value = new Link([]);
    for (let i = 1; i < count; i += 1) value = new Link([move(value)]);
    return move(value);
}
function either(count: int32): Wrap | int32 {
    if (count === 0) return 0;
    return new Wrap(chain(count));
}
export function run(count: int32): int32 {
    const top = either(count);
    return 8;
}`);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
fn main() {
    assert_eq!(library::run(0), 8);
    assert_eq!(library::run(50000), 8);
}`,
    );
});

test("a conditionally moved plain owner needs only Rust's native drop flag", () => {
    const { project, diagnostic } = emit(`
        class Row {
            values: int32[];
            constructor() { this.values = [1]; }
        }
        function take(x: owned<Row>): void {}
        export function use(b: boolean): void {
            const a = new Row();
            if (b) take(move(a));
        }
    `);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /if b \{/);
    assert.doesNotMatch(body, /Space::|live\d+|_released|Release::release|\.read\(\)/);
});

test("an end inside a hook returns the innermost failure through a thousand owners", () => {
    const { project, diagnostic } = emit(`
import { Block, allocate, put, end } from "lang:storage";
import { unsafe } from "lang:unsafe";
import { drop } from "lang:classes";
class Cell<T> {
    private data: Block<T>;
    constructor(value: owned<T>) {
        this.data = allocate<T>(1);
        unsafe(() => put(this.data, 0, move(value)));
    }
    @drop close(this: mut<Cell<T>>): void {
        unsafe(() => end(this.data, 0));
    }
}
class Link {
    readonly next: Cell<Link> | null;
    readonly job: Task<int32> | null;
    constructor(next: owned<Cell<Link> | null>, job: owned<Task<int32> | null>) {
        this.next = move(next);
        this.job = move(job);
    }
}
export function run(job: owned<Task<int32>>): void {
    let value = new Link(null, move(job));
    for (let i = 1; i < 1000; i += 1) value = new Link(new Cell<Link>(move(value)), null);
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    runClient(
        project,
        pending +
            `
fn main() {
    library::case_driver::finish(async {
        let ends = Rc::new(RefCell::new(Vec::new()));
        library::run(pending(&ends, 0, false))?;
        let failure = library::run(pending(&ends, 1, true)).unwrap_err();
        assert_eq!(failure.place(), "other");
        assert_eq!(*ends.borrow(), [0, 1]);
        Ok(())
    }).unwrap();
}`,
    );
});

for (const queueFirst of [false, true]) {
    test("a recursive queue keeps its concrete step, queue first = " + queueFirst, () => {
        const { project, diagnostic } = emit(`
import { drop } from "lang:classes";
class Store<T> {
    readonly items: T[];
    constructor(items: owned<T[]>) { this.items = move(items); }
}
class Leaf { @drop end(this: mut<this>): void {} }
class Branch {
    readonly left: Store<Branch>;
    readonly right: Store<Branch>;
    constructor(children: owned<Branch[]>) {
        this.left = new Store<Branch>(move(children));
        this.right = new Store<Branch>([]);
    }
}
export function go(count: int32): int32 {
    ${queueFirst ? "let top = new Branch([]);" : ""}
    const single = new Store<Leaf>([new Leaf()]);
    ${queueFirst ? "" : "let top = new Branch([]);"}
    for (let i = 1; i < count; i += 1) top = new Branch([move(top)]);
    return 42;
}`);
        assert.equal(diagnostic, null, JSON.stringify(diagnostic));
        const types = project.files.find(file => file.path === "app/main.rs").text;
        assert.equal(types.match(/\bstruct Store\w*</g)?.length, 1);
        assert.match(types, /Step<[^\n]+> for Store<Branch>/);
        runClient(project, "fn main(){assert_eq!(library::go(20000),42);}");
    });
}

test("generic ownership cycles retain direct bounds without asking for their own implementation", () => {
    const { project, diagnostic } = emit(`
import { drop } from "lang:classes";
class A { @drop end(this: mut<this>): void {} }
class B { @drop end(this: mut<this>): void {} }
class Link<T> {
    readonly item: T;
    readonly children: Link<T>[];
    constructor(item: owned<T>) {
        this.item = move(item);
        this.children = [];
    }
}
class Left<T> {
    readonly full: Right<T>;
    constructor(full: owned<Right<T>>) { this.full = move(full); }
}
class Right<T> {
    readonly item: T;
    readonly children: Left<T>[];
    constructor(item: owned<T>) {
        this.item = move(item);
        this.children = [];
    }
}
export function go(): int32 {
    const a = new Link<A>(new A());
    const b = new Link<B>(new B());
    const c = new Left<A>(new Right<A>(new A()));
    const d = new Left<B>(new Right<B>(new B()));
    return 42;
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const text = project.files.find(file => file.path === "app/main.rs").text;
    for (const name of ["Link", "Left", "Right"]) {
        assert.equal(text.match(new RegExp(`\\bstruct ${name}\\w*<`, "g"))?.length, 1);
    }
    assert.doesNotMatch(text, /for (?:Link|Left|Right)<[^>]*>\s+where\s+(?:[\w:]+::)?(?:Link|Left|Right)</);
    runClient(project, "fn main(){assert_eq!(library::go(),42);}");
});

test("a recursive hook precedes the right subtree and then the left subtree", () => {
    const code = `import { drop } from "lang:classes";

import { print } from "./console.js";
class Link {
    readonly index: int32;
    readonly items: Link[];
    constructor(index: int32, items: owned<Link[]>) {
        this.index = index;
        this.items = move(items);
    }
    @drop close(this: mut<this>): void { print(\`\${this.index}\`); }
}
export function main(): void {
    const root = new Link(0, [new Link(1, []), new Link(2, [new Link(3, []), new Link(4, [])])]);
}`;
    const result = runProgram(
        {
            "console.ts": "export declare function print(text: string): void;",
            "main.ts": code,
        },
        [],
    );
    assert.deepEqual(result, { code: 0, output: "0\n2\n4\n3\n1\n", errors: "" });
});

test("clearing saved shared handlers passes the failure of their environments on", () => {
    for (const failing of [false, true]) {
        const { project, diagnostic } = emit(`import { Arc } from "common:arc";
import { Sequence } from "lang:sequences";

type Handler = () => int32;
function* values(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("end"); }
}
class Mark {
    value: int32;
    pending: Sequence<int32>;
    constructor() { this.value = 3; this.pending = values(); }
}
class Entry {
    readonly handler: Handler;
    constructor(handler: owned<Handler>) { this.handler = move(handler); }
}
class List {
    private saved: Arc<Arc<Entry>[]> | null;
    constructor(handler: owned<Handler>) {
        this.saved = new Arc<Arc<Entry>[]>([new Arc<Entry>(new Entry(move(handler)))]);
    }
    clear(this: mut<List>): void { this.saved = null; }
}
function plain(): int32 { return 3; }
export function run(): void {
    ${failing ? "const mark = new Mark();" : ""}
    let list = new List(${failing ? "move((): int32 => mark.value)" : "plain"});
    list.clear();
}`);
        assert.equal(diagnostic, null);
        const text = project.files
            .filter(x => x.path.startsWith("app/"))
            .map(x => x.text)
            .join("\n");
        const arc = project.files.find(file => file.path.endsWith("common/arc.rs")).text;
        assert.equal(arc.match(/\bfn state\b/g)?.length, 1);
        assert.equal(arc.match(/\bfn release_weak\b/g)?.length, 1);
        const method = text.match(/fn clear\([^\n]*\)[^{]*\{[\s\S]*?\n    \}/);
        assert.ok(method, text);
        assert.match(method[0], /Result<[^]*try_release\([^]*\w+\?;/);
        if (failing) {
            assert.doesNotMatch(text, /fn closure_\d+\(/);
            const types = project.files.find(file => file.path === "tsonic_types.rs").text;
            assert.match(types, /struct Captures\d+\s*\{\s*pub\(crate\) _held0: i32/);
            assert.doesNotMatch(types, /fn call\(/);
        }
        // The saved sequence was never started, so its finally block does not run.
        runClient(project, "fn main() { library::run().unwrap(); }");
    }
});

test("synchronous exits drop live owners in reverse order after each acquisition and each transfer", () => {
    const code = `import { drop } from "lang:classes";
import { print } from "./console.js";
class Ticket {
    id: int32;
    constructor(id:int32) { this.id = id; }
    @drop close(this: mut<this>):void { print(\`\${this.id}\`); }
}
class Pair {
    left:Ticket;
    right:Ticket;
    constructor() {this.left=new Ticket(4);this.right=new Ticket(5);}
}
function acquire(id:int32, fail:int32):Ticket {
    if (id === fail) throw new Error("acquire");
    return new Ticket(id);
}
function check(fail:int32):void { if (fail === 4) throw new Error("check"); }
function take(item:owned<Ticket>):void {}
function work(fail:int32):void {
    const a = acquire(1,fail);
    const b = acquire(2,fail);
    const c = acquire(3,fail);
    check(fail);
}
function transfer(pass:boolean,fail:int32):void {
    const a = new Ticket(1);
    const b = new Ticket(2);
    const c = new Ticket(3);
    take(move(b));
    if(pass) take(move(a));
    check(fail);
}
function parts(fail:int32):void {
    const a = new Ticket(1);
    let pair = new Pair();
    take(move(pair.left));
    pair.left = new Ticket(6);
    check(fail);
}
function attempt(fail:int32):void {
    try { work(fail); } catch(e) { print("caught"); }
}
export function main():void {
    attempt(1);attempt(2);attempt(3);attempt(4);attempt(0);
    transfer(false,0);
    try {transfer(true,4);} catch(e) {print("caught");}
    parts(0);
    try {parts(4);} catch(e) {print("caught");}
}`;
    const result = runProgram(
        {
            "console.ts": "export declare function print(text:string):void;",
            "main.ts": code,
        },
        [],
    );
    const order = [
        "caught",
        "1 caught",
        "2 1 caught",
        "3 2 1 caught",
        "3 2 1",
        "2 3 1",
        "2 1 3 caught",
        "4 5 6 1",
        "4 5 6 1 caught",
    ];
    assert.deepEqual(result, { code: 0, output: order.join(" ").split(" ").join("\n") + "\n", errors: "" });
});

test("a failure with three complete native owners uses the Rust stack on both paths", () => {
    const { project, diagnostic } = emit(`import {drop} from "lang:classes";
class Ticket {
    id:int32;
    constructor(id:int32) {this.id=id;}
    @drop close(this:mut<this>):void {this.id=0;}
}
function check(n:int32):void {if(n===0) throw new Error("failed");}
export function run(n:int32):int32 {
    const a=new Ticket(1);
    const b=new Ticket(2);
    const c=new Ticket(3);
    check(n);
    return a.id + b.id + c.id;
}`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /check\(n\)\?;/);
    assert.doesNotMatch(body, /Release::release|let _released|Err\(ts0_error\)/);
});

test("a single live child drops through its enclosing records and optional payload", () => {
    const { project, diagnostic } = emit(`import {drop} from "lang:classes";
class Ticket {
    id:int32;
    constructor(n:int32){this.id=n;}
    @drop end(this:mut<this>):void {this.id=0;}
}
class Holder {
    value:Ticket|null;
    constructor(){this.value=new Ticket(7);}
}
function check(n:int32):void { if(n===0) throw new Error("stop"); }
export function run(n:int32):void {const holder=new Holder(); check(n);}
`);
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /impl Drop for Ticket/);
    assert.doesNotMatch(body, /impl Drop for Holder/);
    const call = body.match(/pub fn run\([^]*?\n\}/)[0];
    assert.doesNotMatch(call, /Release::release|let _released|Err\(ts0_error\)/);
    assert.match(call, /check\(n\)\s*\}$/);
});

test("a complete hook may own replaced vector storage but a refilled take still needs a consuming end", () => {
    const code = `import {drop} from "lang:classes";
import {print} from "./console.js";
class Full {
    data:int32[];
    constructor(){this.data=[1];}
    @drop close(this:mut<this>):void {print("full");}
}
class Split {
    data:int32[];
    constructor(){this.data=[2];}
    @drop close(this:mut<this>):void {print("split");}
}
function consume(v:owned<int32[]>):void {}
function check(fail:boolean):void {if(fail)throw new Error("stop");}
function work(fail:boolean):void {
    let a=new Full();
    a.data=[3];
    let b=new Split();
    consume(move(b.data));
    b.data=[4];
    check(fail);
}
export function main():void {
    work(false);
    try {work(true);}catch(e){print("caught");}
}`;
    const sources = { "main.ts": code, "console.ts": "export declare function print(text:string):void;" };
    const result = runProgram(sources, []);
    assert.deepEqual(result, { code: 0, output: "split\nfull\nsplit\nfull\ncaught\n", errors: "" });
    const { project, diagnostic } = emit(
        code.replace('import {print} from "./console.js";', "function print(text:string):void {}"),
    );
    assert.equal(diagnostic, null);
    const body = project.files.find(file => file.path === "app/main.rs").text;
    assert.match(body, /impl Drop for Full/);
    assert.doesNotMatch(body, /impl Drop for Split/);
});

test("a single element can end on the stack and a pair of hooks ends in reverse", () => {
    const source = `import {drop} from "lang:classes";
import {print} from "./console.js";
class Ticket {
    n:int32;
    constructor(n:int32){this.n=n;}
    @drop close(this:mut<this>):void {print(\`\${this.n}\`);}
}
function check(n:int32):void {if(n===0)throw new Error("stop");}
function one(n:int32):void {const first=[new Ticket(1)];check(n);}
function two(n:int32):void {const pair=[new Ticket(2),new Ticket(3)];check(n);}
export function main():void {
    one(1);
    try {one(0);}catch(e){print("caught");}
    two(1);
    try {two(0);}catch(e){print("caught");}
}`;
    const files = { "main.ts": source, "console.ts": "export declare function print(text:string):void;" };
    assert.deepEqual(runProgram(files, []), { code: 0, output: "1\n1\ncaught\n3\n2\n3\n2\ncaught\n", errors: "" });
    const { project, diagnostic } = emit(
        source.replace('import {print} from "./console.js";', "function print(text:string):void {}"),
    );
    assert.equal(diagnostic, null);
    const text = project.files.find(file => file.path === "app/main.rs").text;
    assert.doesNotMatch(text.match(/pub fn one\([^]*?\n\}/)[0], /Release::release|Err\(ts0_error\)/);
    assert.match(text.match(/pub fn two\([^]*?\n\}/)[0], /Release::release/);
});

test("native ends share a generic owner across different payloads and preserve reverse local order", () => {
    const code = `import {drop} from "lang:classes";
import {print} from "./console.js";
class Start { @drop end(this:mut<this>):void {print("first");} }
class Finish { @drop end(this:mut<this>):void {print("last");} }
class Parcel<T> { value:T; constructor(value:owned<T>){this.value=move(value);} }
function work():void {
    const a=new Parcel<Start>(new Start());
    const b=new Parcel<Finish>(new Finish());
}
export function main():void {work();}`;
    const { project, diagnostic } = emit(
        code.replace('import {print} from "./console.js";', "function print(text:string):void {}"),
    );
    assert.equal(diagnostic, null);
    const body = project.files.map(file => file.text).join("\n");
    assert.equal(body.match(/struct Parcel\w*\b/g)?.length, 1);
    assert.match(body, /struct Parcel<T>/);
    assert.doesNotMatch(body, /impl<T:[^\n]*Release[^\n]*Parcel/);
    const work = body.split("fn work() {")[1].split("\n}")[0];
    assert.doesNotMatch(work, /release\(|drop\(/);
    const result = runProgram(
        { "main.ts": code, "console.ts": "export declare function print(text:string):void;" },
        [],
    );
    assert.deepEqual(result, { code: 0, output: "last\nfirst\n", errors: "" });
});

test("a map row has one declaration across plain and fallible payloads", () => {
    const { project, diagnostic } = emit(`
import { Map } from "common:collections";
export function run(task: owned<Task<int32>>): int32 {
    let plain = new Map<int32, int32>();
    let fallible = new Map<int32, Task<int32>>();
    plain.set(1, 42);
    fallible.set(1, move(task));
    fallible.clear();
    return plain[1];
}`);
    assert.equal(diagnostic, null);
    const rows = project.files.find(file => file.path.endsWith("/collections/rows.rs")).text;
    assert.equal(rows.match(/\bstruct Row\d*</g)?.length, 1);
    const collections = project.files.find(file => file.path.endsWith("common/collections.rs")).text;
    assert.equal(collections.match(/\bfn set(?:_\d+)?\b/g)?.length, 1);
    assert.match(rows, /struct Row<T, U>/);
    assert.match(rows, /impl<U: tsonic_runtime::TryRelease> TryRelease for Row<i32, U>/);
    assert.match(rows, /impl<U: tsonic_runtime::TryRelease> Release for Rows<i32, U>/);
    runMapEnd(project, "assert_eq!(library::run(pending(&ends, 1, false))?, 42);");
});

function runMapEnd(project, success) {
    runClient(
        project,
        pending +
            `
fn main() {
    library::case_driver::finish(async {
        let ends = Rc::new(RefCell::new(Vec::new()));
        ${success}
        assert!(library::run(pending(&ends, 2, true)).is_err());
        assert_eq!(*ends.borrow(), [1, 2]);
        Ok(())
    }).unwrap();
}`,
    );
}

test("a joined map end consumes a plain class and invokes the infallible hook of a second class", () => {
    const { project, diagnostic } = emit(`
import { Map } from "common:collections";
class Plain {
    value: int32;
    constructor(n: int32) { this.value = n; }
}
class Hook {
    value: int32;
    constructor(n: int32) { this.value = n; }
    @drop end(this: mut<this>): void { this.value = 0; }
}
export function run(task: owned<Task<int32>>): int32 {
    let a = new Map<int32, Plain>();
    let b = new Map<int32, Hook>();
    let c = new Map<int32, Task<int32>>();
    let d = new Map<int32, Hook | string>();
    d.set(1, new Hook(9));
    d.clear();
    a.set(1, new Plain(21));
    b.set(1, new Hook(22));
    c.set(1, move(task));
    const sum = a[1].value + b[1].value;
    b.clear();
    a.clear();
    c.clear();
    return sum;
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const text = project.files.map(file => file.text).join("\n");
    assert.match(text, /where\s+(?:[\w:]+::)?Rows<i32, U>:\s+(?:tsonic_runtime::)?Release\b/);
    assert.match(text, /impl TryRelease for Plain\b/);
    assert.match(text, /impl TryRelease for Hook\b/);
    const methods = project.files.find(file => file.path.endsWith("common/collections.rs")).text;
    assert.equal(methods.match(/\bfn set(?:_\d+)?\b/g)?.length, 1);
    runClient(
        project,
        pending +
            `
fn main() {
    library::case_driver::finish(async {
        let ends = Rc::new(RefCell::new(Vec::new()));
        assert_eq!(library::run(pending(&ends, 3, false))?, 43);
        assert_eq!(*ends.borrow(), [3]);
        Ok(())
    }).unwrap();
}`,
    );
});

test("map storage shares fallible ends and clears every live row once after a failure", () => {
    const { project, diagnostic } = emit(`
import { Map } from "common:collections";
class Left {
    readonly job: Task<int32>;
    constructor(job: owned<Task<int32>>) { this.job = move(job); }
}
class Right {
    readonly job: Task<int32>;
    constructor(job: owned<Task<int32>>) { this.job = move(job); }
}
export function run(a: owned<Task<int32>>, b: owned<Task<int32>>, c: owned<Task<int32>>, d: owned<Task<int32>>): boolean {
    let left = new Map<int32, Left>();
    let right = new Map<string, Right>();
    left.set(1, new Left(move(a)));
    left.set(2, new Left(move(b)));
    right.set("first", new Right(move(c)));
    right.set("second", new Right(move(d)));
    let caught: int32 = 0;
    try { left.clear(); } catch (e) { caught += 1; }
    try { right.clear(); } catch (e) { caught += 1; }
    return left.len() === 0 && right.len() === 0 && caught === 2;
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/pub struct Rows\w*[<{ ]/g)?.length, 1);
    const rows = project.files.find(file => file.path.endsWith("/collections/rows.rs")).text;
    for (const method of ["clear", "close", "last", "rest"]) {
        assert.equal(rows.match(new RegExp("\\bfn " + method + "\\b", "g"))?.length, 1, method);
    }
    assert.match(code, /struct Row<T, U>/);
    assert.match(code, /\bTryRelease\b/);
    runClient(
        project,
        pending +
            `
fn main() {
    library::case_driver::finish(async {
        let ends = Rc::new(RefCell::new(Vec::new()));
        let result = library::run(pending(&ends,0,false),pending(&ends,1,true),pending(&ends,2,true),pending(&ends,3,false));
        assert!(result?);
        assert_eq!(*ends.borrow(), [1,0,3,2]);
        Ok(())
    }).unwrap();
}`,
    );
});

test("an open element end in a release hook carries the method bound into the release implementation", () => {
    const { project, diagnostic } = emit(`
import { Block, allocate, put, end } from "lang:storage";
import { unsafe } from "lang:unsafe";
import { drop } from "lang:classes";
class First {
    readonly job: Task<int32>;
    constructor(job: owned<Task<int32>>) { this.job = move(job); }
}
class Second {
    readonly job: Task<int32>;
    constructor(job: owned<Task<int32>>) { this.job = move(job); }
}
class Cell<T> {
    private data: Block<T>;
    constructor(value: owned<T>) {
        this.data = allocate<T>(1);
        unsafe(() => put(this.data, 0, move(value)));
    }
    @drop close(this: mut<Cell<T>>): void {
        unsafe(() => end(this.data, 0));
    }
}
export function run(left: owned<Task<int32>>, right: owned<Task<int32>>): void {
    const first = new Cell<First>(new First(move(left)));
    const second = new Cell<Second>(new Second(move(right)));
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const code = project.files.map(file => file.text).join("\n");
    assert.match(code, /struct Cell<T>/);
    assert.match(code, /impl<T: (?:tsonic_runtime::)?TryRelease> TryRelease for Cell<T>/);
    runClient(
        project,
        pending +
            `
fn main() {
    library::case_driver::finish(async {
        let ends = Rc::new(RefCell::new(Vec::new()));
        let result = library::run(pending(&ends, 0, false), pending(&ends, 1, true));
        assert_eq!(result.unwrap_err().place(), "other");
        assert_eq!(*ends.borrow(), [1, 0]);
        Ok(())
    }).unwrap();
}`,
    );
});

test("generic exchange clears the rejected input and retires its list on failure", () => {
    const { project, diagnostic } = emit(`
import { drop } from "lang:classes";
class Leaf { @drop end(this: mut<this>): void {} }
class First { field: Leaf; constructor() { this.field = new Leaf(); } }
class Second { field: Leaf; constructor() { this.field = new Leaf(); } }
class Box<T> { rows: T[]; constructor() { this.rows = []; } }
function exchange<T>(box: mut<Box<T>>, position: uint32, item: owned<T>): origins<T, box> {
    const last = box.rows.len();
    if (position >= last) {
        let unused: T[] = [move(item)];
        unused.clear();
        throw new Error("invalid position");
    }
    box.rows.push(move(item));
    box.rows.swap(position, last);
    return box.rows.remove(last);
}
export function run(): int32 {
    let first = new Box<First>();
    let second = new Box<Second>();
    let caught: int32 = 0;
    try { exchange(first, 0, new First()); } catch (e) { caught += 1; }
    try { exchange(second, 0, new Second()); } catch (e) { caught += 1; }
    return caught;
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    runClient(project, "fn main() { assert_eq!(library::run(), 2); }");
});

test("a fixed string key closes both ordered value types through Map destruction", () => {
    const { project, diagnostic } = emit(`
import { Map } from "common:collections";
import { drop } from "lang:classes";
class Leaf { @drop end(this: mut<this>): void {} }
class First { a: Leaf; b: Leaf; constructor() { this.a = new Leaf(); this.b = new Leaf(); } }
class Second { a: Leaf; b: Leaf; constructor() { this.a = new Leaf(); this.b = new Leaf(); } }
export function run(): uint32 {
    let first = new Map<string, First>();
    let second = new Map<string, Second>();
    first.set("first", new First());
    second.set("second", new Second());
    return first.len() + second.len();
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    runClient(project, "fn main() { assert_eq!(library::run().unwrap(), 2); }");
});

test("a fixed integer key closes both task values through Map destruction", () => {
    const { project, diagnostic } = emit(`
import { Map } from "common:collections";
class First {
    readonly job: Task<int32>;
    constructor(job: owned<Task<int32>>) { this.job = move(job); }
}
class Second {
    readonly job: Task<int32>;
    constructor(job: owned<Task<int32>>) { this.job = move(job); }
}
export function run(a: owned<Task<int32>>, b: owned<Task<int32>>): void {
    let first = new Map<uint64, First>();
    let second = new Map<uint64, Second>();
    first.set(1, new First(move(a)));
    second.set(2, new Second(move(b)));
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    runClient(
        project,
        pending +
            `
fn main() {
    library::case_driver::finish(async {
        let ends = Rc::new(RefCell::new(Vec::new()));
        let result = library::run(pending(&ends, 0, false), pending(&ends, 1, true));
        assert_eq!(result.unwrap_err().place(), "other");
        assert_eq!(*ends.borrow(), [1, 0]);
        Ok(())
    }).unwrap();
}`,
    );
});

test("an end with unknown callbacks shares the same written storage operation", () => {
    const { project, diagnostic } = emit(`
import { Block, end, allocate, put } from "lang:storage";
import { unsafe } from "lang:unsafe";
type Read = () => int32;
class First { readonly cb: origins<Read, cb>; constructor(cb: owned<Read>){this.cb=move(cb);} }
class Second { readonly cb: origins<Read, cb>; constructor(cb: owned<Read>){this.cb=move(cb);} }
function finish<T>(rows: mut<Block<T>>):void { unsafe(() => end(rows, 0)); }
function finishBoth(first: owned<Read>, second: owned<Read>): void {
    let a = allocate<First>(1);
    let b = allocate<Second>(1);
    unsafe(() => put(a, 0, new First(move(first))));
    unsafe(() => put(b, 0, new Second(move(second))));
    finish<First>(a);
    finish<Second>(b);
}
function left(): int32 { return 1; }
function right(): int32 { return 2; }
export function run(): void { finishBoth(left, right); }
`);
    assert.equal(diagnostic, null);
    const main = project.files.find(file => file.path === "app/main.rs").text;
    assert.equal(main.match(/\bfn finish(?:_\d+)?[<(]/g)?.length, 1, main);
    runClient(project, "fn main() { let (): () = library::run(); }");
});

for (const [first, second] of [
    ["Single", "Pair"],
    ["Pair", "Single"],
]) {
    test(`ordered map storage releases native and explicit values together, ${first} first`, () => {
        const { project, diagnostic } = emit(`
import { Map } from "common:collections";
import { drop } from "lang:classes";
class Leaf { @drop end(this: mut<this>): void {} }
class Single {
    field: Leaf;
    constructor() { this.field = new Leaf(); }
}
class Pair {
    first: Leaf;
    second: Leaf;
    constructor() { this.first = new Leaf(); this.second = new Leaf(); }
}
export function run(): uint32 {
    let first = new Map<string, ${first}>();
    let second = new Map<string, ${second}>();
    first.set("first", new ${first}());
    second.set("second", new ${second}());
    return first.len() + second.len();
}`);
        assert.equal(diagnostic, null, JSON.stringify(diagnostic));
        const rows = project.files.find(file => file.path.endsWith("collections/rows.rs")).text;
        assert.match(rows, /impl<U: (?:tsonic_runtime::)?Release> Release for Rows\w*<String, U>/);
        assert.match(
            rows,
            /impl<U: (?:tsonic_runtime::)?Release> Release for Row(?:_\d+)?<String, U>[^]*?Release::release\(self\.value\)/,
        );
        runClient(project, "fn main() { assert_eq!(library::run().unwrap(), 2); }");
    });
}

test("mixed generic ends release the replaced local and both arguments in reverse order", () => {
    const { project, diagnostic } = emit(`
import { drop } from "lang:classes";
class Leaf { @drop end(this: mut<this>): void {} }
class Single { field: Leaf; constructor() { this.field = new Leaf(); } }
class Pair {
    first: Leaf;
    second: Leaf;
    constructor() { this.first = new Leaf(); this.second = new Leaf(); }
}
function dispose<T>(item: owned<T>): void {}
function both<T, U>(a: owned<T>, b: owned<U>): void {}
function discard<T>(a: owned<T>, b: owned<T>): void {
    let value = move(a);
    value = move(b);
}
export function run(): void {
    dispose(new Single());
    dispose(new Pair());
    both(new Single(), new Pair());
    both(new Pair(), new Single());
    discard(new Single(), new Single());
    discard(new Pair(), new Pair());
}`);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const main = project.files.find(file => file.path === "app/main.rs").text;
    const dispose = main.match(/fn dispose<[^]*?\n\}/)[0];
    const both = main.match(/fn both<[^]*?\n\}/)[0];
    const discard = main.match(/fn discard<[^]*?\n\}/)[0];
    assert.match(dispose, /Release::release\(item\)/);
    assert.match(both, /Release::release\(b\);\s*Release::release\(a\);/);
    assert.match(discard, /Release::release\(value\);\s*value = [^;]+;\s*Release::release\(value\);/);
    runClient(project, "fn main() { let (): () = library::run(); }");
});

for (const [first, second] of [
    ["Plain", "Pair"],
    ["Pair", "Plain"],
]) {
    test(`a marker uses no release bound but its consuming method does, ${first} first`, () => {
        const { project, diagnostic } = emit(`
import { drop } from "lang:classes";
class Leaf { @drop end(this: mut<this>): void {} }
class Single { field: Leaf; constructor() { this.field = new Leaf(); } }
class Pair {
    first: Leaf;
    second: Leaf;
    constructor() { this.first = new Leaf(); this.second = new Leaf(); }
}
class Plain { value: uint32; constructor(n: uint32) { this.value = n; } }
class Mark<T> {
    readonly position: uint32;
    constructor(position: uint32) { this.position = position; }
    dispose(item: owned<T>): void {}
}
export function run(): uint32 {
    const first = new Mark<${first}>(1);
    const second = new Mark<${second}>(2);
    const single = new Mark<Single>(3);
    ${first === "Pair" ? "first" : "second"}.dispose(new Pair());
    single.dispose(new Single());
    return first.position + second.position;
}`);
        assert.equal(diagnostic, null, JSON.stringify(diagnostic));
        const main = project.files.find(file => file.path === "app/main.rs").text;
        assert.match(main, /impl<T> Mark<T> \{[^}]*fn new\(/, main);
        assert.match(
            main,
            /impl<T: (?:tsonic_runtime::)?Release> Mark<T> \{[^}]*fn dispose\([^}]*Release::release\(item\)/,
            main,
        );
        runClient(project, "fn main() { assert_eq!(library::run(), 3); }");
    });
}

for (const movedFirst of [true, false]) {
    test(`a refilled field selects one consuming hook for the generic owner, moved first = ${movedFirst}`, () => {
        const whole = "let whole = new Cell<int32[]>([1], 1);";
        const split = "let split = new Cell<uint32[]>([2], 2);";
        const code = `import {drop} from "lang:classes";
import {print} from "./console.js";
class Cell<T> {
    data: T;
    id: int32;
    constructor(value: owned<T>, id: int32) { this.data = move(value); this.id = id; }
    @drop close(this: mut<this>): void { print(\`\${this.id}\`); }
}
function consume(value: owned<uint32[]>): void {}
function check(fail: boolean): void { if (fail) throw new Error("stop"); }
function work(fail: boolean): void {
    ${movedFirst ? split : whole}
    ${movedFirst ? whole : split}
    consume(move(split.data));
    split.data = [3];
    check(fail);
}
export function main(): void {
    work(false);
    try { work(true); } catch (e) { print("caught"); }
}`;
        const { project, diagnostic } = emit(
            code.replace('import {print} from "./console.js";', "function print(text:string):void {}"),
        );
        assert.equal(diagnostic, null, JSON.stringify(diagnostic));
        const body = project.files.find(file => file.path === "app/main.rs").text;
        assert.equal(body.match(/\bstruct Cell\w*\b/g)?.length, 1, body);
        assert.match(body, /impl<T> Release for Cell<T>/, body);
        assert.doesNotMatch(body, /Drop for Cell/);
        assert.equal(body.match(/\bfn close\w*\(/g)?.length, 1, body);
        const sources = { "main.ts": code, "console.ts": "export declare function print(text:string):void;" };
        const order = movedFirst ? "1\n2\n" : "2\n1\n";
        assert.deepEqual(runProgram(sources, []), { code: 0, output: order + order + "caught\n", errors: "" });
    });
}

for (const forward of [false, true]) {
    test("a foreign option shares a failing end " + (forward ? "through an open caller" : "directly"), () => {
        const { project, diagnostic } = emit(`
import { Map } from "common:collections";
import type { Instant as Endpoint } from "std::time";
${forward ? "function store<T>(map:mut<Map<int32,T>>, value:owned<T>):void { map.set(1,move(value)); }" : ""}
export function run(task: owned<Task<int32>>): void {
    let plain = new Map<int32, Endpoint | null>();
    let failing = new Map<int32, Task<int32>>();
    ${forward ? "store<Endpoint | null>(plain,null); store<Task<int32>>(failing,move(task));" : "plain.set(1,null); failing.set(1,move(task));"}
    plain.clear();
    failing.clear();
}`);
        assert.equal(diagnostic, null, JSON.stringify(diagnostic));
        const text = project.files.map(file => file.text).join("\n");
        assert.equal(
            text.match(/impl (?:\w+::)*TryRelease<EndWitness> for (?:\w+::)*(?:Endpoint|Instant)\b/g)?.length,
            1,
        );
        assert.doesNotMatch(text, /TryRelease<EndWitness> for Option</);
        assert.equal(text.match(/struct Map\w*<T, U>/g)?.length, 1);
        assert.match(text, /trait TryEndRoute:\s*(?:\w+::)*TryRelease<Self::Via>/);
        assert.match(text, /impl TryEndRoute for (?:\w+::)*(?:Endpoint|Instant)\s*\{\s*type Via = EndWitness;/);
        assert.match(text, /impl<T: TryEndRoute> TryEndRoute for Option<T>\s*\{\s*type Via = T::Via;/);
        assert.doesNotMatch(text, /\bEnd\d+\b/);
        if (forward) {
            assert.match(text, /fn store<T:\s*(?:\w+::)*TryEndRoute>/);
        }
        runMapEnd(project, "library::run(pending(&ends, 1, false))?;");
    });
}
