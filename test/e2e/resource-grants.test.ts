import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const library = `
import { Shared, Weak, Mutex, Atomic, Sequence, Task } from "tsonic/resources";
import { FixedArray } from "tsonic/collections";
`;
function refusal(label: string, program: string, code: string) {
    test(label, () => {
        const text = library + program + good;
        const result = check(text);
        assert.equal(result.kind(), Rejected, program);
        assert.throws(() => result.program());
        const first = result.diagnostics().at(0);
        assert.equal(first.code(), code, text.slice(first.span().start(),first.span().end()) + " in " + program);
    });
}

const slot = `
function inc(n:mut<int32>):void { n += 1; }
function clear(x:mut<int32|null>):void { x = null; }
function edit(x:mut<int32>):mut<int32> { return x; }
`;
for (const receiver of [false,true]) {
    const place = receiver ? "this.value" : "a[0]";
    const wrap = (body:string) => slot + (receiver
        ? "class Box { value:int32|null; constructor() { this.value=1; } apply(this:mut<Box>):void {" + body + "} }"
        : "function apply(a:mut<FixedArray<int32|null,2>>):void {" + body + "}");
    const kind = receiver ? "receiver" : "array element";
    const live = `if (${place} === null) return; let child: mut<int32> = edit(${place});`;
    test(kind + " may switch after the last payload use", () => {
        assert.equal(check(library + wrap(live + `inc(child); clear(${place});`) + good).kind(), Accepted);
    });
    refusal(kind + " cannot switch under a live payload", wrap(live + `clear(${place}); inc(child);`), "LOAN02");
    refusal(kind + " needs a proof for the payload", wrap(`inc(${place});`), "CALL03");
}

const either = `
class Cell {
    value: int32;
    constructor() { this.value=1; }
    choose(this:mut<Cell>, other:mut<int32>, flag:boolean):mut<int32,this|other> {
        if (flag) return this.value;
        return other;
    }
}
`;
for (const place of ["a.value", "b"]) {
    refusal("a returned location keeps " + place + " as a possible origin", either + `
        function use(a:mut<Cell>, b:mut<int32>, flag:boolean):void {
            let selected:mut<int32> = a.choose(b,flag);
            ${place} = 9;
            selected += 1;
        }`, "LOAN02");
}
refusal("the receiver has no preference over another possible input", either.replace("mut<int32,this|other>", "mut<int32>"), "ORIGIN01");
refusal("a method cannot borrow the same field as its receiver", either +
    "function use(a:mut<Cell>):void { a.choose(a.value,true); }", "ACCESS03");

const editor = `
class Editor {
    current: mut<int32, x>;
    constructor(x: mut<int32>) { this.current = x; }
}
`;
refusal("an editor cannot duplicate an exclusive loan", editor +
    "function use(x:mut<int32>):void { let e = new Editor(x); copy(e); }", "CAP04");
refusal("putting an editor in a generic wrapper does not extend its origins", editor + `
    class Box<T> { item:T; constructor(x:owned<T>) { this.item=move(x); } }
    function leak(x:mut<int32>):Box<Editor> { let y = 0; return new Box<Editor>(new Editor(y)); }`, "ORIGIN02");
refusal("a repeatedly callable capture cannot transfer its environment on invocation", `
    @reference class File {}
    function consume(x:owned<File>):void {}
    function leak():()=>void { const v=new File(); return move(() => { consume(move(v)); }); }`, "ARROW02");

refusal("shared ownership needs an explicit retain", `
    function use(x:owned<Shared<int32>>):void {}
    function f():void { const s = new Shared<int32>(1); use(s); }`, "BODY04");
refusal("a mutable loan cannot replace a shared payload", "function f(s:Shared<int32>):void { s.value = 2; }", "FIELD06");
refusal("mandatory completion cannot be left to the last strong owner", `
    class Ticket { @finish end(this:owned<Ticket>):void {} }
    function create():void { new Shared<Ticket>(new Ticket()); }`, "FINISH02");
refusal("an ordinary const field cannot impersonate an atomic", `
    class Count { n:int32; constructor(){ this.n=0; } }
    function f():void { const c = new Count(); c.n += 1; }`, "FIELD06");
refusal("the same mutex cannot grant twice on a known path", `
    function f(m:Mutex<int32>):void { using a = m.lock(); using b = m.lock(); }`, "LOCK02");
refusal("a guard cannot be manually released or duplicated", "function f(m:Mutex<int32>):void { const a=m.lock(); }", "LOCK01");
refusal("a guard cannot escape through its payload", `
    function f(m:Mutex<int32>):mut<int32,m> { using a=m.lock(); return a.value; }`, "ORIGIN01");
refusal("a captured guard cannot be returned", `
    function f(m:Mutex<int32>):()=>int32 { using a=m.lock(); return () => a.value; }`, "LOCK01");
refusal("a generic identity cannot extend guarded storage into the caller", `
    function id<T>(x:mut<T>):mut<T> { return x; }
    function f(m:Mutex<int32>, input:mut<int32>):mut<int32,input> { using a=m.lock(); return id(a.value); }`, "ORIGIN02");
refusal("replacement cannot keep guarded storage beyond unlock", editor + `
    function f(m:Mutex<int32>, out:mut<Editor>):void {
        using a=m.lock();
        out = new Editor(a.value);
    }`, "ORIGIN02");

refusal("a cleanup handler cannot let an arithmetic fault escape", `
    class Item {
        n:int32;
        constructor(n:int32) { this.n=n; }
        @drop drop(this:mut<Item>):void { const x=1/this.n; }
    }`, "DROP03");
refusal("a cleanup handler cannot suspend", `
    async function later():Task<int32> { return 1; }
    class Item { @drop drop(this:mut<Item>):void { const x=await later(); } }`, "SUSPEND02");

test("checking a nonthrowing drop loop requires no termination proof", () => {
    const text = `
        class Pending {
            flag: Atomic<boolean>;
            constructor() { this.flag = new Atomic<boolean>(true); }
            @drop end(this:mut<Pending>):void { while(this.flag.load()) {} }
        }`;
    assert.equal(check(library + text + good).kind(), Accepted);
});
