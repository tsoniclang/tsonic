import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected, checkSource, ExternalModule, ExternalOperation, ExternalParameter, SourceInput,
    SourceProject, ProjectRoot } from "../reader/client.mjs";
import { check, generous, good, observe, root } from "../fixtures/consumer.ts";

const view = `
class View implements Copyable {
    value: borrow<int8, x>;
    constructor(x: int8) { this.value = x; }
}
type Forward = (v: owned<View>) => View;
function pass(v: owned<View>): View { return move(v); }
`;
const store = view + `
@reference class Box {
    item: View;
    constructor(item: owned<View>) { this.item = move(item); }
}
function store(v: owned<View>): View {
    new Box(copy(v));
    return move(v);
}
`;

function reject(source: string, near: string, outcome = check(source + good)) {
    assert.equal(outcome.kind(), Rejected, source);
    assert.throws(() => outcome.program());
    const issue = outcome.diagnostics().at(0);
    const label = source.slice(issue.span().start(), issue.span().end());
    assert.equal(issue.code(), "ORIGIN02", label);
    const start = source.lastIndexOf(near);
    assert.ok(start >= 0 && issue.span().start() >= start && issue.span().start() < start + near.length,
        label + " at " + issue.span().start() + " expected " + near);
}

test("an explicit independent input remains legal for a direct storing function", () => {
    const result = check(store + good);
    assert.equal(result.kind(), Accepted);
    const { unit, use } = observe(result.program());
    const nodes = unit.nodes();
    const independent: string[] = [];
    for (let i = 0; i < nodes.count(); i += 1) {
        const ref = nodes.at(i);
        const span = unit.node(ref).value().span();
        const text = store.slice(span.start(), span.end());
        if ((text === "item: owned<View>" || text === "v: owned<View>") && use(ref).requiresIndependentStorage()) {
            independent.push(text);
        }
    }
    assert.deepEqual(independent, ["item: owned<View>", "v: owned<View>"]);
});

for (const [name, body, site] of [
    ["argument", "function use(f:Forward):void {} function f():void { use(store); }", "store"],
    ["local", "function f():void { const op:Forward = store; }", "store"],
    ["field", "class Holder { op:Forward; constructor() { this.op = store; } }", "store"],
    ["return", "function f():Forward { return store; }", "store"],
    ["union", "function f():Forward|null { return store; }", "store"],
    ["conditional", "function f(flag:owned<boolean>):Forward { return flag ? pass : store; }", "store"],
    ["arrow", "function f():Forward { return (x) => store(move(x)); }", "(x) =>"],
    ["moved closure", "function f():Forward { return move((x:owned<View>):View => store(move(x))); }", "(x:owned"],
    ["nested conversion", "function f():()=>Forward { return () => store; }", "store"],
    ["relay", "function f():Forward { return relay; } function relay(x:owned<View>):View { return store(move(x)); }", "relay;"],
    ["mutual recursion", `
        function a(v:owned<View>):View { return b(move(v)); }
        function b(v:owned<View>):View {
            if (v.value === 0) return a(move(v));
            return store(move(v));
        }
        function f():Forward { return a; }`, "a;"],
    ["throw after storing", `
        function fail(v:owned<View>):View {
            new Box(copy(v));
            try { checked(v.value + 1); } catch (error) { throw move(error); }
            return move(v);
        }
        function f():Forward { return fail; }`, "fail;"],
] as const) {
    test("a retaining callback is rejected at conversion through " + name, () => reject(store + body, site));
}

test("an owned scalar may be stored and returned by a callback", () => {
    const text = `
        @reference class Box { item:int8; constructor(item:int8) { this.item = item; } }
        function store(x:owned<int8>):int8 { new Box(x); return x; }
        function use<T>(op:(v:owned<T>)=>T, v:owned<T>):origins<T,v> { return op(move(v)); }
        function run(x:int8):int8 { return use(store,x); }`;
    assert.equal(check(text + good).kind(), Accepted);
});

test("only a nonretaining foreign function can promise a scoped input", () => {
    const declaration = "export declare function foreign(v:owned<View>):View;";
    const text = view + declaration + "function f():Forward { return foreign; }" + good;
    for (const retained of [false, true]) {
        const key = root();
        const input = new ExternalParameter("None", "None", retained, "Never", "None", null);
        const op = new ExternalOperation(text.indexOf(declaration), [input], "Never", "Independent", false, null);
        const contract = new ExternalModule(key, "v1", text, [op]);
        const unit = new SourceInput(key, "entry.ts", "src/entry.ts", new TextEncoder().encode(text), contract);
        const result = checkSource(new SourceProject(ProjectRoot.application(key), [unit], [], generous, true));
        if (retained) reject(text, "foreign;", result);
        else assert.equal(result.kind(), Accepted);
    }
});

test("covering only one field of an owned pair still requires independence", () => {
    const text = view + `
        class Pair {
            left: origins<View,a>; right: origins<View,b>;
            constructor(a:owned<View>, b:owned<View>) { this.left=move(a); this.right=move(b); }
        }
        function use(f:(a:owned<Pair>,b:owned<Pair>)=>origins<Pair,{left:a;right:b}>, x:int8):void {
            f(new Pair(new View(x),new View(x)), new Pair(new View(x),new View(x)));
        }`;
    reject(text, "f(new Pair(new View(x),new View(x)), new Pair(new View(x),new View(x)))");
});

for (const type of ["Task<int8>", "Sequence<int8>"]) {
    test(type + " callback cannot detach a borrowed input", () => {
        const text = 'import { Task, Sequence } from "tsonic/resources";' + view + "function use(f:(v:owned<View>)=>" + type + ", x:int8):void { f(new View(x)); }";
        reject(text, "new View(x)");
    });
}
