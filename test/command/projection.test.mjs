import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { application } from "../support/project.mjs";

function command(cwd, action, expected = 0) {
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath,[entry, action],{cwd,timeout:60000,encoding:"utf8"});
    if (result.error) throw result.error;
    const report = result.stdout + result.stderr;
    assert.equal(result.status, expected, report);
    return report;
}

function library(names, source) {
    const cwd = mkdtempSync(join(tmpdir(), "public forms "));
    command(cwd,"new");
    application(cwd);
    writeFileSync(join(cwd,"tsonic.json"), JSON.stringify({targets:{csharp:{exports:{"src/main.ts":names}}}}));
    writeFileSync(join(cwd,"src/main.ts"), source);
    return cwd;
}

function run(cwd, caller) {
    command(cwd,"build");
    const manifest = JSON.parse(readFileSync(join(cwd,"out/csharp/manifest.json"),"utf8"));
    const owner = manifest.exports[0].type;
    writeFileSync(join(cwd,"Probe.cs"), `using System;
using Api = ${owner};
${manifest.host ? "using CallerHost = " + manifest.host + ";" : ""}
${typeof caller === "function" ? caller(manifest) : caller}`);
    const report = execFileSync("dotnet",["run","--project","Example.csproj","-c","Release"],
        {cwd, timeout:90000, encoding:"utf8"});
    assert.doesNotMatch(report,/warning [A-Z]+[0-9]+/);
}

test("Error values copy only the message in both directions", () => {
    const cwd = library(["message","fresh","maybe"], `
export function message(value: Error): string { return value.message; }
export function fresh(text: string): Error { return new Error(text); }
export function maybe(value: owned<Error | null>): Error | null { return move(value); }`);
    run(cwd,`class Probe {
    static void Main() {
        const string text = "before\\0after 🦊";
        var input = new ArgumentException(text);
        if (Api.message(input) != text) throw new Exception("input");
        Exception fresh = Api.fresh(text);
        var result = Api.maybe(input);
        if (fresh.Message != text || result?.Message != text || result == input) throw new Exception("copy");
        if (Api.maybe(null) != null) throw new Exception("absence");
    }
}`);
});

test("spans borrow scalar data and converted slices write back before release", () => {
    const cwd = library(["first","write","replaceWord"], `
export function first(xs: Slice<int32>): int32 { return xs[0]; }
export function write(xs: mut<Slice<int32>>): void { xs[0] = 19; }
export function replaceWord(xs: mut<Slice<string>>): void { xs[0] = "after"; }`);
    run(cwd,`class Probe {
    static void Main() {
        Span<int> xs = stackalloc int[2] { 9, 13 };
        if (Api.first(xs[1..]) != 13) throw new Exception("read");
        Api.write(xs);
        if (xs[0] != 19) throw new Exception("write");
        string[] words = ["before", "kept"];
        Api.replaceWord(words);
        if (words[0] != "after" || words[1] != "kept") throw new Exception("convert");
    }
}`);
});

test("reads of scalars and small records become CLR values", () => {
    const cwd = library(["bit","pair"], `class Pair implements ImplicitlyCopyable {
    x: int32;
    y: int32;
    constructor(x:int32, y:int32) { this.x = x; this.y = y; }
}
export function bit(x: int32): borrow<int32, x> { return x; }
export function pair(x: Pair): borrow<Pair, x> { return x; }`);
    run(cwd,`class Probe {
    static void Main() {
        if (Api.bit(31) != 31) throw new Exception("scalar");
        var p = Api.pair(new() { x=2, y=3 });
        if (p.x != 2 || p.y != 3) throw new Exception("record");
    }
}`);
});

test("maps and sets copy through the read-only CLR interfaces in enumeration order", () => {
    const cwd = library(["entries","keys","order"], `
export function entries(input: owned<Map<string,string>>): Map<string,string> { return move(input); }
export function keys(input: owned<Set<int32>>): Set<int32> { return move(input); }
export function order(input: Map<string,int32>): int32 {
    let n: int32 = 0;
    for (const entry of input) n = n * 10 + entry.value;
    return n;
}`);
    run(cwd,`using System.Collections.Generic;
class Probe {
    static void Main() {
        IReadOnlyDictionary<string,string> source = new Dictionary<string,string>{{"a","one"},{"b","two"}};
        Dictionary<string,string> result = Api.entries(source);
        result["a"] = "new";
        if (source["a"] != "one" || result["b"] != "two") throw new Exception("aliases");
        IReadOnlySet<int> keys = new SortedSet<int> { 9, 3 };
        HashSet<int> copy = Api.keys(keys);
        if (!copy.Remove(3) || !keys.Contains(3) || copy.Count != 1) throw new Exception("set");
        var sorted = new SortedDictionary<string,int> { ["b"] = 2, ["a"] = 1 };
        if (Api.order(sorted) != 12) throw new Exception("input order");
    }
}`);
});

test("public names follow classes, aliases and structure across selections", () => {
    let prior;
    for (const more of [false,true]) {
        const cwd = library([...(more ? ["add"] : []),"weigh","width","box"], `
export function add(x:{zone:string}):string { return x.zone; }
export type Weight = {grams:uint32};
export type Mass = Weight;
export class Box { n:int32; constructor(n:int32){ this.n=n; } }
export function weigh(x:Weight):uint32 { return x.grams; }
export function width(x:{width:int32}):int32 { return x.width; }
export function box(x:Box):int32 { return x.n; }`);
        run(cwd,`class Probe {
    static void Main() {
        if (Api.weigh(new(){grams=31}) != 31 || Api.width(new(){width=8}) != 8 ||
            Api.box(new(){n=7}) != 7) throw new Exception();
    }
}`);
        const {exports, types} = JSON.parse(readFileSync(join(cwd,"out/csharp/manifest.json"),"utf8"));
        assert.match(exports[0].type,/\.main$/);
        assert.ok(types.some(t => t.name === "Box" && t.origin.source === "main.ts"));
        assert.deepEqual(types.find(t => t.name === "Weight")?.aliases, ["Mass"]);
        const record = types.find(t => t.parts.includes("width: int"));
        assert.match(record.name,/^Record_[0-9a-f]{8}$/);
        if (more) assert.equal(record.name, prior);
        prior = record.name;
    }
});

test("reference handles preserve identity across transfer and release once", () => {
    const cwd = library(["create","read","same","consume","write"], `
@reference class Ticket {
    n:int32;
    constructor(n:int32){this.n=n;}
}
export function create(n:int32):Ticket { return new Ticket(n); }
export function read(value:Ticket):int32 { return value.n; }
export function same(value:owned<Ticket>):Ticket { return move(value); }
export function consume(value:owned<Ticket>):int32 { return value.n; }
export function write(value:mut<Ticket>):void { value.n=13; }`);
    run(cwd,`class Probe {
    static void Main() {
        var x = Api.create(9);
        if (!x.GetType().IsSealed || Api.read(x) != 9) throw new Exception("read");
        if (!ReferenceEquals(x,Api.same(x))) throw new Exception("identity");
        var y = x;
        Api.write(ref y);
        if (!ReferenceEquals(x,y) || Api.consume(x) != 13) throw new Exception("update");
        try { Api.read(x); throw new Exception("transfer"); } catch (ObjectDisposedException) {}
        x.Dispose();
        var z = Api.create(11);
        if (ReferenceEquals(z,x)) throw new Exception("reuse");
        z.Dispose();
        z.Dispose();
        try { Api.read(z); throw new Exception("dispose"); } catch (ObjectDisposedException) {}
    }
}`);
});

test("async reference results transfer their cleanup obligation to the caller", () => {
    const cwd = library(["open","read"], `import { mark } from "./Counter";
class Payload {
    n:int32;
    constructor(n:int32){ this.n=n; }
    @drop end(this:mut<Payload>):void { mark(); }
}
@reference class Resource {
    payload:Payload;
    constructor(n:int32){ this.payload=new Payload(n); }
}
export async function open(n:int32):Task<Resource> { return new Resource(n); }
export function read(x:Resource):int32 { return x.payload.n; }`);
    writeFileSync(join(cwd,"package.json"),JSON.stringify({name:"probe"}));
    writeFileSync(join(cwd,"src/Counter.ts"),"export declare function mark():void;");
    writeFileSync(join(cwd,"src/Counter.rules.json"),JSON.stringify({
        mark:{thread:"any",requires:"nothing",fails:false,inputs:[]}
    }));
    writeFileSync(join(cwd,"src/Counter.cs"),
        "namespace probe; public static class Counter { public static int Calls; public static void mark() => ++Calls; }");
    run(cwd,`class Probe {
    static void Main() => CallerHost.Run(async () => {
        var x = await Api.open(17);
        if (Api.read(x) != 17) throw new Exception("lost owner");
        if (probe.Counter.Calls != 0) throw new Exception("early cleanup");
        x.Dispose();
        x.Dispose();
        if (probe.Counter.Calls != 1) throw new Exception("cleanup count");
    });
}`);
});

test("mutable updates before a suspension need a synchronous CLR entry", () => {
    const cwd = library(["update"], `
async function pause():Task<void> {}
export async function update(x:mut<int32>):Task<void> { x=31; await pause(); }`);
    assert.match(command(cwd,"build",1),/CSHARP_EXPORT.*x.*CLR ref cannot survive suspension/);
});

test("CLR cursors copy each item and dispose synchronous and asynchronous producers", () => {
    const cwd = library(["numbers","words"], `
export function* numbers(): Sequence<int32> { yield 2; yield 3; }
export async function* words(): AsyncSequence<string> { yield "alpha"; yield "beta"; }`);
    run(cwd,`class Probe {
    static void Main() => CallerHost.Run(async () => {
        var values = Api.numbers();
        using (var e = values.GetEnumerator()) {
            if (!e.MoveNext() || e.Current != 2) throw new Exception("first");
        }
        try { values.GetEnumerator(); throw new Exception("second reader"); }
        catch (InvalidOperationException) {}
        var text = "";
        await foreach (var s in Api.words()) text += s;
        if (text != "alphabeta") throw new Exception("all");
        await using var early = Api.words().GetAsyncEnumerator();
        if (!await early.MoveNextAsync() || early.Current != "alpha") throw new Exception("early");
    });
}`);
});

test("foreign cursor input names the array alternative", () => {
    const cwd = library(["consume"], `export function consume(input: owned<Sequence<int32>>): void {}`);
    assert.match(command(cwd,"check",1),/CSHARP_EXPORT.*cursor.*array/);
});

test("module and class collisions qualify every declaration and closed application", () => {
    const cwd = library(["score"], `import type { Row } from "./shape";
export type { Row } from "./shape";
export class Cell<T extends Copyable> {
    value:T;
    constructor(value:owned<T>){ this.value=move(value); }
}
export function score(a:Cell<int32>,b:Cell<uint32>,c:Row):int32 { return a.value+c.score; }`);
    writeFileSync(join(cwd,"src/shape.ts"),"export type Row = { score:int32 };");
    const exports = {"src/main.ts":["score"]};
    for (const root of ["left","right"]) {
        mkdirSync(join(cwd,"src",root));
        exports[`src/${root}/values.ts`] = ["read"];
        writeFileSync(join(cwd,"src",root,"values.ts"),`
export class Point { x:int32; constructor(x:int32){this.x=x;} }
export function read(v:Point):int32 { return v.x; }`);
    }
    writeFileSync(join(cwd,"tsonic.json"),JSON.stringify({targets:{csharp:{exports}}}));
    run(cwd,manifest => {
        const owners = manifest.exports.filter(row=>row.name==="read").map(row=>row.type);
        assert.equal(new Set(owners).size,2);
        for (const prefix of ["Cell","Point"]) {
            const rows = manifest.types.filter(t=>t.name.startsWith(prefix));
            assert.equal(new Set(rows.map(row=>row.name)).size,2);
            assert.ok(rows.every(row=>row.name !== prefix));
        }
        assert.ok(manifest.types.some(t=>t.name==="Row"));
        const score = manifest.exports.find(row=>row.name==="score").type;
        return `class Probe {
    static void Main() {
        if (${score}.score(new(){value=2},new(){value=1},new(){score=7})!=9) throw new Exception();
        if (${owners[0]}.read(new(){x=3})!=3 || ${owners[1]}.read(new(){x=4})!=4) throw new Exception();
    }
}`;
    });
});
