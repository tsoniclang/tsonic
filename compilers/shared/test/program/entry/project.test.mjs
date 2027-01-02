import { addSchema, graphImports } from "../../project/graph-schema.mjs";
import { checkConstants } from "../constants.mjs";
import { checkConstructorOrigins } from "../ownership/constructor-origins.mjs";
import { checkPrerequisites } from "../prerequisites.mjs";
import { checkOverloads } from "../typing/overloads.mjs";
import { checkInference } from "../typing/inference.mjs";
import { checkTemplates } from "../templates.mjs";
import { checkCollections } from "../collections.mjs";
import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;

before(async () => {
    api = await compileClient("test/program/entry/project.tsonic.ts", { roots: ["src/index.ts"] });
});

function check(
    files,
    {
        application = false,
        schema = false,
        roots = ["entry.ts"],
        instances = 100,
        diagnostics = 100,
        steps = 10000,
        work = 100000000,
    } = {},
) {
    const project = api.createProject(application);
    if (schema) {
        addSchema(api, project);
    }
    api.limitSource(project, 10, 1000000, 100000, diagnostics);
    api.limitAnalysis(project, 128, work, instances);
    api.limitEvaluation(project, steps, 128, 100000);
    api.beginAutoImports(project, "app", "tsonic.json", 0, 100);
    api.useAmbient(project, "app", "lang:all", "tsonic.json", 0, 8);
    for (const [path, text] of Object.entries(files)) {
        api.addModule(project, "app", path, Buffer.from(schema ? text + graphImports : text));
    }
    for (const path of roots) {
        api.addRoot(project, "app", path);
    }
    return api.checkSource(project);
}

function accepted(result) {
    assert.equal(result.issue, null);
    assert.equal(result.limit, null);
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.assembly?.program);
    return result.assembly?.program;
}

function application(text) {
    return check({ "entry.ts": text }, { application: true });
}

test("an empty application has an exit at the closing brace", () => {
    const text = "export function main(): void {}\n";
    const program = accepted(application(text));
    assert.equal(api.returnPosition(program), text.indexOf("}"));
    assert.equal(api.instanceCount(program), 1);
});

test("the signature of main has the declared result, also of an async function", () => {
    for (const [text, result] of [
        ["export function main(): void {}", "Void"],
        ["export async function main(): Task<void> {}", "Task"],
        ["async function work(): Task<void> {} export function main(): Task<void> { return work(); }", "Task"],
    ]) {
        assert.equal(api.startResult(accepted(application(text))), result, text);
    }
    assert.equal(api.startResult(accepted(check({ "entry.ts": "export function run(): void {}" }))), null);
});

test("application diagnostics identify the entry declaration or the offending part of its signature", () => {
    for (const [text, code, at] of [
        ["function main(): void {}", "ENTRY01", "main"],
        ["export function main(): int32 { return 1; }", "ENTRY02", "int32"],
        ["export function main(n: int32): void {}", "ENTRY03", "n:"],
        ["export function main(): void {} export function main(x: int32): void {}", "ENTRY04", "main(x"],
        ["export function main<T>(): void {}", "ENTRY05", "<T>"],
    ]) {
        const result = application(text);
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.start]),
            [[code, text.indexOf(at)]],
            text,
        );
    }
});

test("only the root closure publishes code or constants and spends the instance budget", () => {
    const text = "function dead(): int32 {return 30 + 12;} export function run(): int32 {return 1;}";
    const program = accepted(check({ "entry.ts": text }, { instances: 1 }));
    assert.equal(api.instanceCount(program), 1);
    assert.equal(api.constantCount(program), 1);
    assert.deepEqual(api.programEntries(program), [{ root: 0, name: "run" }]);
    const invalid = check({ "entry.ts": text.replace("30 + 12", "false") });
    assert.equal(invalid.assembly, null);
    assert.deepEqual(
        invalid.diagnostics.map(d => d.code),
        ["BODY02"],
    );
});

test("mutual recursion reserves each function once and stops at the instance limit", () => {
    const files = {
        "entry.ts":
            "function odd(n:int32):boolean{return n !== 0 && even(n-1);}" +
            "export function even(n:int32):boolean{return n === 0 || odd(n-1);}",
    };
    assert.equal(api.instanceCount(accepted(check(files, { instances: 2 }))), 2);
    const limited = check(files, { instances: 1 });
    assert.equal(limited.assembly, null);
    assert.equal(limited.limit.dimension, "instances");
});

test("an instance limit shows the recursive call and each request that led to it", () => {
    const text = [
        "function total<N extends comptime<int32>>(): int32 {",
        "    if (N === 0) return 0;",
        "    const next = N - 1;",
        "    return N + total<next>();",
        "}",
        "export function run(): int32 { return total<4>(); }",
    ].join("\n");
    const budget = { instances: 8 };
    assert.ok(accepted(check({ "entry.ts": text }, budget)));
    const deeper = text.replace("total<4>", "total<8>");
    const { limit } = check({ "entry.ts": deeper }, budget);
    assert.equal(limit.dimension, "instances");
    assert.equal(limit.operation, "specialization");
    const path = limit.trail.map(site => deeper.slice(site.start, site.end));
    assert.deepEqual(path, [...Array(budget.instances).fill("total<next>()"), "total<8>()", "run"]);
});

test("two uninitialized reads have distinct primary sites and the same declaration", () => {
    const text = "export function run(): int32 {let y: int32; return y + y;}";
    const result = check({ "entry.ts": text });
    assert.equal(result.assembly, null);
    assert.deepEqual(
        result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
        [
            ["LOCAL01", text.indexOf("y +"), text.indexOf("y:")],
            ["LOCAL01", text.lastIndexOf("y"), text.indexOf("y:")],
        ],
    );
    const capped = check({ "entry.ts": text }, { diagnostics: 1 });
    assert.deepEqual(capped.diagnostics, []);
    assert.equal(capped.limit.dimension, "diagnostics");
});

test("two roots re-exporting a function keep their own names and share the body", () => {
    const files = {
        "z.ts": 'export { f as second } from "./lib.js";',
        "lib.ts": "export function f(): int32 {return 7;}",
        "a.ts": 'export { f as first } from "./lib.js";',
    };
    const program = accepted(check(files, { roots: ["z.ts", "a.ts"] }));
    assert.equal(api.instanceCount(program), 1);
    assert.deepEqual(
        api.programModules(program).map(m => m.module),
        ["a.ts", "lib.ts", "z.ts"],
    );
    assert.deepEqual(
        api.programEntries(program),
        [
            { root: 0, name: "first" },
            { root: 2, name: "second" },
        ],
        "in the order of the modules",
    );
});

test("private classes and their hooks are checked but stay out of the public closure", () => {
    const used = "class Used { n:int32; constructor(){this.n=1;} @drop close(this:mut<Used>):void{} }";
    const unused = "class Unused { @drop close(this:mut<Unused>):void{} }";
    const body = "export function run():int32 { const b=new Used(); return b.n; }";
    const program = accepted(check({ "entry.ts": used + unused + body }));
    assert.equal(api.instanceCount(program), 3);
    assert.equal(api.classCount(program), 1);
    assert.equal(api.cleanupCount(program), 1);
    const bad = unused.replace("void{}", "void{this.missing=1;}");
    const result = check({ "entry.ts": used + bad + body });
    assert.deepEqual(
        result.diagnostics.map(d => d.code),
        ["FIELD04"],
    );
});

test("a field must be restored on normal and failure edges", () => {
    const source =
        "class Box { a:int32; constructor(){this.a=1;} } function eat(n:owned<int32>):void{} " +
        "export function run(n:int32):void { let b=new Box(); eat(move(b.a)); ";
    const fixed = "if(n>0)b.a=1;else b.a=2;";
    accepted(check({ "entry.ts": source + fixed + "}" }));
    for (const [tail, site] of [
        ["}", "}"],
        ["let k=2/n; " + fixed + "}", "2/n"],
    ]) {
        const text = source + tail;
        const result = check({ "entry.ts": text });
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [["MOVE02", site]],
        );
    }
});

test("finish and missing construction diagnostics use the closing brace", () => {
    const cases = [
        ["class C { n:int32; constructor(){} } export function run():void{}", "FIELD01"],
        ["class C { @finish end(this:owned<C>):void{} } export function run():void{let c=new C();}", "FINISH02"],
    ];
    for (const [text, code] of cases) {
        const result = check({ "entry.ts": text });
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [[code, "}"]],
        );
    }
});

test("a local or returned loan checks each conditional arm independently", () => {
    for (const statement of ["return flag ? x : 2;", "let q:mut<int32> = flag ? x : 2; return x;"]) {
        const text = "export function run(flag:boolean,x:mut<int32>):mut<int32>{" + statement + "}";
        const result = check({ "entry.ts": text });
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [["LOAN01", "2"]],
        );
    }
    const changed =
        "function change(n:mut<int32>):void{} export function run(f:boolean,x:mut<int32>,y:mut<int32>):void{" +
        "change(f?x:y);}";
    assert.deepEqual(
        check({ "entry.ts": changed }).diagnostics.map(d => d.code),
        ["ACCESS01"],
    );
});

test("materializing a call result respects the loan and copy modes", () => {
    const read = "function read(x:int32):borrow<int32>{return x;}";
    const change = "function change(x:mut<int32>):mut<int32>{return x;}";
    const run = body => check({ "entry.ts": read + change + "export function run(x:mut<int32>):int32{" + body + "}" });
    accepted(run("return read(x);"));
    accepted(run("return change(x).clone();"));
    accepted(run("const k=change(x);return k;"));
    assert.deepEqual(
        run("return change(x);").diagnostics.map(d => d.code),
        ["LOAN01"],
    );
    assert.deepEqual(
        run("const k=change(x);k+=1;return k;").diagnostics.map(d => d.code),
        ["LOCAL02"],
    );
    assert.deepEqual(
        run("let k=read(x);k+=1;return k;").diagnostics.map(d => d.code),
        ["ACCESS01"],
    );
});

test("a missing receiver and an uninitialized member have separate source locations", () => {
    const box = body => "class Box { a:int32; constructor(){" + body + "} } ";
    const rows = text =>
        check({ "entry.ts": text }).diagnostics.map(d => [
            d.code,
            text.slice(d.site.start, d.site.end),
            d.related.map(r => text.slice(r.start, r.end)),
        ]);
    const moved = box("this.a=1;") + "export function run():int32{let b=new Box();let k=move(b);return b.a;}";
    assert.deepEqual(rows(moved), [["LOCAL01", "b", ["b"]]]);
    const call = box("eat(this);this.a=1;") + "function eat(b:Box):void{} export function run():void{}";
    assert.deepEqual(rows(call), [["FIELD03", "this", []]]);
    const early = box("this.a=this.a;") + "export function run():void{}";
    assert.deepEqual(rows(early), [
        ["FIELD05", "a", ["a"]],
        ["FIELD01", "}", ["a"]],
    ]);
});

test("finish obligations point to the entire local declaration or the producing expression", () => {
    const prefix = "class Task { @finish close(this:owned<Task>):void{} } export function run():void{";
    for (const [body, primary, related] of [
        ["let t=new Task();", "}", "let t=new Task();"],
        ["new Task();", "new Task()", "new Task()"],
    ]) {
        const text = prefix + body + "}";
        const result = check({ "entry.ts": text });
        const slice = site => text.slice(site.start, site.end);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, slice(d.site), d.related.map(slice)]),
            [["FINISH02", primary, [related]]],
        );
    }
});

test("a numeric operation needs an error path past an unfinished owner only if it can fail", () => {
    const run = statement =>
        check({
            "entry.ts":
                "class Tx{@finish commit(this:owned<Tx>):void{}}" +
                "export function f(n:int32,m:int32):void{const two=2;let b=n;const tx=new Tx();" +
                statement +
                ";move(tx).commit();}",
        });
    for (const statement of [
        "b=n/2",
        "b=n%2",
        "b=n/two",
        "b=n/(two-1)",
        "b=n<<3",
        "b=int32(1.5)",
        "b/=2",
        "b%=two",
        "b=-two",
        "b=two+two",
        "b=-n",
        "b=n+two",
    ]) {
        accepted(run(statement));
    }
    for (const statement of ["b=n/m", "b=n%0", "b/=m", "b=n/b", "b=n%m", "b=n<<uint32(m)"]) {
        assert.deepEqual(
            run(statement).diagnostics.map(d => d.code),
            ["FINISH02"],
            statement,
        );
    }
});

test("loans distinguish simultaneous arguments, a broken local, and an escaped origin", () => {
    const distinct =
        "function plus(a:mut<int32>,b:mut<int32>):void{a+=b;}" +
        "export function run():void{let x=1;let y=2;plus(x,y);}";
    const borrow = "export function run():int32{let x=1;let p:mut<int32> = x;x=2;return p;}";
    const escape = "export function run(x:int32):borrow<int32,x>{let b=1;return b;}";
    for (const [bad, good, code, use, origin] of [
        [distinct.replace("x,y", "x,x"), distinct, "ACCESS03", "x);", "x,x"],
        [borrow, borrow.replace("return p", "return x"), "LOAN02", "p;", "let p"],
        [escape, escape.replace("return b", "return x"), "ORIGIN02", "b;", "let b"],
    ]) {
        accepted(check({ "entry.ts": good }));
        const result = check({ "entry.ts": bad });
        assert.equal(result.assembly, null);
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, d.site.start, d.related.map(s => s.start)]),
            [[code, bad.indexOf(use), [bad.indexOf(origin)]]],
        );
    }
});

test("a hook can only read a loan while its backing is alive", () => {
    const prefix =
        "class H{n:borrow<int32>;constructor(n:int32){this.n=n;}" +
        "@drop close(this:mut<H>):void{this.n;}} export function run():void{";
    accepted(check({ "entry.ts": prefix + "let x=1;let h:H;h=new H(x);}" }));
    const text = prefix + "let h:H;let x=1;h=new H(x);}";
    const result = check({ "entry.ts": text });
    assert.deepEqual(
        result.diagnostics.map(d => [d.code, d.site.start, d.related.map(s => s.start)]),
        [["LOAN02", text.lastIndexOf("}"), [text.indexOf("let h")]]],
    );
});

test("only storage that lasts can support a local loan", () => {
    const prefix =
        "class P{n:int32;constructor(n:int32){this.n=n;}}" +
        "class W{p:P;constructor(){this.p=new P(1);}}" +
        "function see(x:int32):void{} function g(p:P):borrow<int32>{return p.n;}" +
        "function first(p:mut<P>):mut<int32>{return p.n;}" +
        "export function run(flag:boolean):void{let p=new P(1);";
    const run = body => check({ "entry.ts": prefix + body + "}" });
    for (const [body, code, site] of [
        ["const m:borrow<P> = new P(1);see(m.n);", "LOAN01", "new P(1)"],
        ["const m:mut<int32> = first(new P(1));m=3;", "ACCESS01", "new P(1)"],
        ["const m:borrow<P> = new W().p;see(m.n);", "LOAN01", "new W()"],
        ["const m:borrow<int32> = g(new P(1));see(m);", "LOAN01", "new P(1)"],
        ["const m=g(new P(1));", "LOAN01", "new P(1)"],
        ["const m:borrow<int32> = flag ? p.n : g(new P(1));", "LOAN01", "new P(1)"],
        ["const m:borrow<P> = new P(1);m();", "LOAN01", "new P(1)"],
    ]) {
        const text = prefix + body + "}";
        assert.deepEqual(
            run(body).diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [[code, site]],
            body,
        );
    }
    accepted(run("see(g(new P(1)));see(new W().p.n);"));
    accepted(run("const m=g(p);see(m);"));
    accepted(run("const m:borrow<int32> = flag ? p.n : g(p);see(m);"));
});

test("a transfer blames the rejected input or the escaping expression", () => {
    const box = "class D{a:mut<int32,a>;b:mut<int32,b>;constructor(a:mut<int32>,b:mut<int32>){this.a=a;this.b=b;}}";
    for (const [text, code, site] of [
        [box + "export function f(d:mut<D>,e:owned<D>):void{d=move(e);}", "ORIGIN02", "move(e)"],
        ["export function f():void{let x:int32;move(x);}", "LOCAL01", "x"],
        [
            "class P{n:int32;constructor(){this.n=1;}} export function f():void{" +
                "let p=new P();move(p.n);move(p.n);p.n=1;}",
            "MOVE02",
            "p.n",
        ],
    ]) {
        const result = check({ "entry.ts": text });
        assert.deepEqual(
            result.diagnostics.map(d => [d.code, text.slice(d.site.start, d.site.end)]),
            [[code, site]],
        );
    }
});

test("each spread reserves room for only the following individual elements", () => {
    const prefix = "export function main(): void { const xs: int32[] = [4]; const ys: int32[] = [5]; ";
    for (const [literal, counts] of [
        ["[0, ...xs, 1, 2, ...move(ys), ...xs, 3]", [3, 1, 1]],
        ["[...xs, 1, ...ys, ...xs]", [1, 0, 0]],
    ]) {
        const program = accepted(application(prefix + "const all: int32[] = " + literal + "; }"));
        assert.deepEqual([...api.appendCounts(program)], counts, literal);
    }
});

test("hold sites on both ends cover the destination or subscript", () => {
    const prefix =
        "class P { x: int32 | null; constructor() { this.x = null; } } " +
        "function v(): int32 { return 1; } function i(): uint32 { return 0; } export function main(): void { ";
    for (const [statement, site, pairs] of [
        ["let p = new P(); p.x = v();", "p.x", 1],
        ["let p = new P(); p.x ??= v();", "p.x", 1],
        ["let a: int32[2] = [1, 2]; a[i()] = v();", "a[i()]", 2],
    ]) {
        const text = prefix + statement + " }";
        const start = text.indexOf(site);
        const expected = Array.from({ length: pairs * 2 }, () => [start, start + site.length]).flat();
        assert.deepEqual([...api.holdSites(accepted(application(text)))], expected, statement);
    }
});

test("hold sites for a choice identify each receiver and resume at the subscript", () => {
    const subscript = "(flag() ? x : y)[i()]";
    const text =
        "function i(): uint32 { return 0; } function flag(): boolean { return true; } " +
        "export function main(): void { let x: int32[1] = [1]; let y: int32[1] = [2]; const n = " +
        subscript +
        "; }";
    const start = text.indexOf(subscript);
    const x = start + subscript.indexOf("x"),
        y = start + subscript.indexOf("y");
    const end = start + subscript.length;
    assert.deepEqual([...api.holdSites(accepted(application(text)))], [x, x + 1, start, end, y, y + 1, start, end]);
});

checkCollections(check, accepted);

checkTemplates(() => api, check, accepted);
checkInference(() => api, check, accepted);
checkOverloads(() => api, check, accepted);
checkPrerequisites(() => api, check, accepted);
checkConstructorOrigins(check, accepted);
checkConstants(() => api, check, accepted);
