import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good } from "../fixtures/consumer.ts";

const prelude = `
    import { Task, Sequence, Mutex, Shared, Atomic } from "tsonic/resources";
    class View {
        n: borrow<int32,x>;
        constructor(x:int32) { this.n=x; }
    }
    class Ticket { @finish end(this:owned<Ticket>):void {} }
    async function pause():Task<int32> { return 2; }
`;
function reject(name:string, body:string, code:string) {
    test(name, () => {
        const text = prelude + body + good;
        const result = check(text);
        assert.equal(result.kind(),Rejected,body);
        assert.throws(() => result.program());
        const issue = result.diagnostics().at(0);
        assert.equal(issue.code(),code,text.slice(issue.span().start(),issue.span().end()) + " in " + body);
    });
}

reject("generator inputs require an owner before the first resume", `
    function* stream(x:int32):Sequence<int32> { yield x; }`, "SUSPEND01");
reject("a borrowed parameter cannot move from the prefix to the continuation", `
    async function read(x:int32):Task<int32> { const y=await pause(); return x+y; }`, "SUSPEND03");
reject("a view remains borrowed through an owned wrapper", `
    async function read(x:int32):Task<int32> {
        const v = new View(x);
        const y = await pause();
        return v.n + y;
    }`, "SUSPEND03");
reject("a scoped callback may not forward a borrowed result across await", `
    async function f(cb:(v:owned<View>)=>View, x:int32):Task<int32> {
        const v = cb(new View(x));
        const y = await pause();
        return v.n + y;
    }`, "SUSPEND03");
reject("the task frame cannot retain a borrowed callback", `
    async function f(cb:(v:owned<View>)=>View):Task<int32> {
        const y = await pause();
        const v = cb(new View(y));
        return v.n;
    }`, "SUSPEND03");
reject("a captured borrowed input prevents an arrow from crossing await", `
    async function f(x:int32):Task<int32> {
        const cb = ():int32 => x;
        const y = await pause();
        return cb()+y;
    }`, "SUSPEND03");
reject("a borrow held only by a prepared left operand is live at await", `
    function read(v:View, n:int32):int32 { return v.n+n; }
    async function f(x:int32):Task<int32> { return read(new View(x), await pause()); }`, "SUSPEND03");
reject("a guard needed only by cleanup still cannot cross a yield", `
    function* f():Sequence<int32> { const m=new Mutex<int32>(1); using g=m.lock(); yield 1; }`, "SUSPEND03");
reject("a guard cannot cross an immediately ready await", `
    async function f():Task<int32> { const m=new Mutex<int32>(1); using g=m.lock(); return await pause(); }`, "SUSPEND03");
reject("cancelling at yield cannot abandon a mandatory transaction", `
    function* f():Sequence<int32> { const t=new Ticket(); yield 1; move(t).end(); }`, "FINISH02");
reject("a finalizer reached by close cannot suspend again", `
    function* f():Sequence<int32> { try { yield 1; } finally { yield 2; } }`, "CLOSE01");
reject("a required query cannot suspend by a direct task call", "const x = comptime(pause());", "CONST03");
reject("a required query cannot suspend through a helper", `
    function relay():int32 { const t=pause(); return 2; }
    const x=comptime(relay());`, "CONST03");

const capability = `
    function send<T extends Sendable>(t:T):void {}
    function share<T extends Shareable>(t:T):void {}
`;
test("tasks transfer, mutexes guard transferable state, atomic fields share", () => {
    const text=prelude + capability + `
        function f(task:Task<int32>, guard:Mutex<Task<int32>>, cell:Shared<Atomic<int32>>):void {
            send(task); send(guard); share(guard); send(cell); share(cell);
        }
        async function g(x:int32):Task<int32> {
            const v=new View(x);
            const before=v.n;
            const y=await pause();
            return before+y;
        }
    `;
    assert.equal(check(text+good).kind(),Accepted);
});
for (const [type, requirement] of [
    ["Task<int32>","share"], ["Shared<Task<int32>>","send"], ["Shared<Task<int32>>","share"],
    ["Mutex<View>","send"], ["Mutex<View>","share"], ["View","send"],
]) {
    reject(type + " fails the " + requirement + " bound", capability +
        `function f(v:${type}):void { ${requirement}<${type}>(v); }`, "BOUND01");
}
for (const role of ["Sendable","Shareable"]) {
    reject(role + " cannot be asserted by an implements clause", `class Fake implements ${role} {}`, "CAP01");
}
