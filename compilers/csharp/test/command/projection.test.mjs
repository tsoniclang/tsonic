import * as locations from "../support/locations.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import test from "node:test";
import { application, moduleSource, sdkTargets } from "../support/project.mjs";

function command(cwd, action, expected = 0) {
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [entry, action], { cwd, timeout: 60000, encoding: "utf8" });
    if (result.error) {
        throw result.error;
    }
    const report = result.stdout + result.stderr;
    assert.equal(result.status, expected, report);
    return report;
}

function library(names, source) {
    const cwd = temporaryDirectory("public forms ");
    command(cwd, "new");
    application(cwd);
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({ targets: { csharp: { exports: { "src/main.ts": names } } } }),
    );
    writeFileSync(join(cwd, "src/main.ts"), source);
    return cwd;
}

function run(cwd, caller) {
    command(cwd, "build");
    const manifest = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    const owner = manifest.exports[0].type;
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using System;
using Api = ${owner};
${typeof caller === "function" ? caller(manifest) : caller}`,
    );
    const report = execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
        encoding: "utf8",
    });
    assert.doesNotMatch(report, /warning [A-Z]+[0-9]+/);
}

test("Error values copy only the message in both directions", () => {
    const cwd = library(
        ["message", "fresh", "maybe"],
        `
export function message(value: Error): string { return value.message; }
export function fresh(text: string): Error { return new Error(text); }
export function maybe(value: owned<Error | null>): Error | null { return move(value); }`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        const string text = "before\\0after 🦊";
        var input = new ArgumentException(text);
        if (Api.Message(input) != text) throw new Exception("input");
        Exception fresh = Api.Fresh(text);
        var result = Api.Maybe(input);
        if (fresh.Message != text || result?.Message != text || result == input) throw new Exception("copy");
        if (Api.Maybe(null) != null) throw new Exception("absence");
    }
}`,
    );
});

test("spans borrow scalar data and converted slices write back before release", () => {
    const cwd = library(
        ["first", "write", "replaceWord", "add"],
        `
function head(xs: Slice<int32>): int32 { return xs[0]; }
export function first(xs: Slice<int32>): int32 { return head(xs); }
export function write(xs: mut<Slice<int32>>): void { xs[0] = 19; }
export function add(n:mut<int32>):void { n+=1; }
export function replaceWord(xs: mut<Slice<string>>): void { xs[0] = "after"; }`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        Span<int> xs = stackalloc int[2] { 9, 13 };
        if (Api.First(xs[1..]) != 13) throw new Exception("read");
        Api.Write(xs);
        if (xs[0] != 19) throw new Exception("write");
        Api.Add(ref xs[0]);
        if (xs[0] != 20) throw new Exception("ref");
        string[] words = ["before", "kept"];
        Api.ReplaceWord(words);
        if (words[0] != "after" || words[1] != "kept") throw new Exception("convert");
    }
}`,
    );
});

test("reads of scalars and small records become CLR values", () => {
    const cwd = library(
        ["bit", "pair"],
        `import { Copy } from "lang:capabilities";
class Pair implements Copy {
    x: int32;
    y: int32;
    constructor(x:int32, y:int32) { this.x = x; this.y = y; }
}
export function bit(x: int32): borrow<int32, x> { return x; }
export function pair(x: Pair): borrow<Pair, x> { return x; }`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        if (Api.Bit(31) != 31) throw new Exception("scalar");
        var p = Api.Pair(new() { X=2, Y=3 });
        if (p.X != 2 || p.Y != 3) throw new Exception("record");
    }
}`,
    );
});

test("maps and sets cross the public boundary as their own class handles", () => {
    const cwd = library(
        ["entries", "keys", "pass", "order", "contains"],
        `import { Map, Set } from "common:collections";
export function entries(): Map<string,int32> {
    let data = new Map<string,int32>();
    data.set("b", 2);
    data.set("a", 1);
    return move(data);
}
export function keys(): Set<int32> {
    let data = new Set<int32>();
    data.insert(9);
    data.insert(3);
    return move(data);
}
export function pass(input: owned<Map<string,int32>>): Map<string,int32> { return move(input); }
export function order(input: Map<string,int32>): int32 {
    let n: int32 = 0;
    for (const entry of input) { n = n * 10 + entry.value; }
    return n;
}
export function contains(input: Set<int32>, key: int32): boolean { return input.contains(key); }`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        using var data = Api.Entries();
        // HLD 01, single-owner value handles: a consumed handle is empty and an owned result has a fresh one.
        using var moved = Api.Pass(data);
        if (ReferenceEquals(data, moved) || Api.Order(moved) != 21) { throw new Exception("map"); }
        try { Api.Order(data); throw new Exception("consumed"); } catch (ObjectDisposedException) {}
        using var keys = Api.Keys();
        if (!Api.Contains(keys, 3) || Api.Contains(keys, 5)) { throw new Exception("set"); }
        keys.Dispose();
        try { Api.Contains(keys, 9); throw new Exception("disposed"); } catch (ObjectDisposedException) {}
    }
}`,
    );
});

test("public names follow classes, aliases and structure across selections", () => {
    let prior;
    for (const more of [false, true]) {
        const cwd = library(
            [...(more ? ["add"] : []), "weigh", "width", "box"],
            `
export function add(x:{zone:string}):string { return x.zone; }
export type Weight = {grams:uint32};
export type Mass = Weight;
export class Box { n:int32; constructor(n:int32){ this.n=n; } }
export function weigh(x:Weight):uint32 { return x.grams; }
export function width(x:{width:int32}):int32 { return x.width; }
export function box(x:Box):int32 { return x.n; }`,
        );
        run(
            cwd,
            `class Probe {
    static void Main() {
        if (Api.Weigh(new(){Grams=31}) != 31 || Api.Width(new(){Width=8}) != 8 ||
            Api.Box(new(){N=7}) != 7) throw new Exception();
    }
}`,
        );
        const { exports, types } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
        assert.match(exports[0].type, /\.Main$/);
        assert.ok(types.some(t => t.name === "Box" && t.origin.source === "main.ts"));
        assert.deepEqual(types.find(t => t.name === "Weight")?.aliases, [
            { instance: "project", module: "main.ts", name: "Mass" },
        ]);
        const record = types.find(t => t.parts.includes("Width: int"));
        assert.match(record.name, /^Record[0-9A-Fa-f]{8}$/);
        if (more) {
            assert.equal(record.name, prior);
        }
        prior = record.name;
    }
});

test("reference handles preserve identity across transfer and release once", () => {
    const cwd = library(
        ["create", "read", "same", "consume", "write"],
        `import { reference } from "lang:classes";

@reference class Ticket {
    n:int32;
    constructor(n:int32){this.n=n;}
}
export function create(n:int32):Ticket { return new Ticket(n); }
export function read(value:Ticket):int32 { return value.n; }
export function same(value:owned<Ticket>):Ticket { return move(value); }
export function consume(value:owned<Ticket>):int32 { return value.n; }
export function write(value:mut<Ticket>):void { value.n=13; }`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        var x = Api.Create(9);
        if (!x.GetType().IsSealed || Api.Read(x) != 9) throw new Exception("read");
        if (!ReferenceEquals(x,Api.Same(x))) throw new Exception("identity");
        var y = x;
        Api.Write(ref y);
        if (!ReferenceEquals(x,y) || Api.Consume(x) != 13) throw new Exception("update");
        try { Api.Read(x); throw new Exception("transfer"); } catch (ObjectDisposedException) {}
        x.Dispose();
        var z = Api.Create(11);
        if (ReferenceEquals(z,x)) throw new Exception("reuse");
        z.Dispose();
        z.Dispose();
        try { Api.Read(z); throw new Exception("dispose"); } catch (ObjectDisposedException) {}
    }
}`,
    );
});

test("async reference results transfer their cleanup obligation to the caller", () => {
    const cwd = library(
        ["open", "read", "drain"],
        `import { run } from "common:executor/loop";
export function drain(): void { run(); }
import { reference, drop } from "lang:classes";
import { mark } from "./Counter";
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
export function read(x:Resource):int32 { return x.payload.n; }`,
    );
    writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ name: "counting", dependencies: { "@tsonic/common": "*" } }),
    );
    writeFileSync(
        join(cwd, "src/Counter.ts"),
        `import { attr, native } from "lang:attributes";
import { Counter as ProviderApi } from "./Counter.cs";
attr(native({binds:ProviderApi.mark,thread:"any", requires:"nothing", fails:false}));
export declare function mark():void;`,
    );
    writeFileSync(
        join(cwd, "src/Counter.cs"),
        "namespace probe; public static class Counter { public static int Calls; public static void mark() => ++Calls; }",
    );
    run(
        cwd,
        manifest => `class Probe {
    static void Main() {
        using var owner = new ${manifest.exports.find(row => row.name === "open").executor}();
        owner.enter(caller => {
        var pending = Api.Open(caller, 17);
        Api.Drain(caller);
        var x = pending.GetAwaiter().GetResult();
        if (Api.Read(x) != 17) throw new Exception("lost owner");
        if (probe.Counter.Calls != 0) throw new Exception("early cleanup");
        x.Dispose();
        x.Dispose();
        if (probe.Counter.Calls != 1) throw new Exception("cleanup count");
        });
    }
}`,
    );
});

test("mutable updates before a suspension need a synchronous CLR entry", () => {
    const cwd = library(
        ["update"],
        `
async function pause():Task<void> {}
export async function update(x:mut<int32>):Task<void> { x=31; await pause(); }`,
    );
    assert.match(command(cwd, "build", 1), /CSHARP_EXPORT.*x.*CLR ref cannot survive suspension/);
});

test("CLR cursors copy each item and dispose synchronous and asynchronous producers", () => {
    const cwd = library(
        ["numbers", "words"],
        `import { Sequence, AsyncSequence } from "lang:sequences";

export function* numbers(): Sequence<int32> { yield 2; yield 3; }
export async function* words(): AsyncSequence<string> { yield "alpha"; yield "beta"; }`,
    );
    run(
        cwd,
        manifest => `class Probe {
    static void Main() {
        using var owner = new global::Tsonic.Platform.Executor();
        owner.enter(caller => Check(caller).GetAwaiter().GetResult());
    }
    static async System.Threading.Tasks.Task Check(global::Tsonic.Platform.Executor caller) {
        var values = Api.Numbers(${manifest.exports.find(row => row.name === "numbers").executor ? "caller" : ""});
        using (var e = values.GetEnumerator()) {
            if (!e.MoveNext() || e.Current != 2) throw new Exception("first");
        }
        try { values.GetEnumerator(); throw new Exception("second reader"); }
        catch (InvalidOperationException) {}
        var text = "";
        await foreach (var s in Api.Words(${manifest.exports.find(row => row.name === "words").executor ? "caller" : ""})) text += s;
        if (text != "alphabeta") throw new Exception("all");
        await using var early = Api.Words(${manifest.exports.find(row => row.name === "words").executor ? "caller" : ""}).GetAsyncEnumerator();
        if (!await early.MoveNextAsync() || early.Current != "alpha") throw new Exception("early");
    }
}`,
    );
});

test("foreign cursor input names the array alternative", () => {
    const cwd = library(
        ["consume"],
        `import { Sequence } from "lang:sequences";
export function consume(input: owned<Sequence<int32>>): void {}`,
    );
    assert.match(command(cwd, "check", 1), /CSHARP_EXPORT.*cursor.*array/);
});

test("module and class collisions qualify every declaration and closed application", () => {
    const cwd = library(
        ["score"],
        `import { Clone } from "lang:capabilities";
import type { Row } from "./shape";
export type { Row } from "./shape";
export class Cell<T extends Clone> {
    value:T;
    constructor(value:owned<T>){ this.value=move(value); }
}
export function score(a:Cell<int32>,b:Cell<uint32>,c:Row):int32 { return a.value+c.score; }`,
    );
    writeFileSync(join(cwd, "src/shape.ts"), "export type Row = { score:int32 };");
    const exports = { "src/main.ts": ["score"] };
    for (const root of ["left", "right"]) {
        mkdirSync(join(cwd, "src", root));
        exports[`src/${root}/values.ts`] = ["read"];
        writeFileSync(
            join(cwd, "src", root, "values.ts"),
            `
export class Point { x:int32; constructor(x:int32){this.x=x;} }
export function read(v:Point):int32 { return v.x; }`,
        );
    }
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ targets: { csharp: { exports } } }));
    run(cwd, manifest => {
        const owners = manifest.exports.filter(row => row.name === "read").map(row => row.type);
        assert.equal(new Set(owners).size, 2);
        assert.ok(owners.every(name => !name.includes("__")));
        const cells = manifest.types.filter(t => t.name.startsWith("Cell"));
        assert.equal(new Set(cells.map(row => row.name)).size, 2);
        assert.ok(cells.every(row => row.name !== "Cell"));
        const points = manifest.types.filter(t => t.name === "Point");
        assert.equal(new Set(points.map(row => row.type)).size, 2);
        assert.ok(points.some(row => row.type.endsWith(".Right.Point")));
        assert.ok(points.some(row => row.type.endsWith(".Left.Point")));
        assert.ok(manifest.types.some(t => t.name === "Row"));
        const score = manifest.exports.find(row => row.name === "score").type;
        return `class Probe {
    static void Main() {
        if (${score}.Score(new(){Value=2},new(){Value=1},new(){Score=7})!=9) throw new Exception();
        if (${owners[0]}.Read(new(){X=3})!=3 || ${owners[1]}.Read(new(){X=4})!=4) throw new Exception();
    }
}`;
    });
});

test("single owner handles move once and exclude callback and concurrent moves", () => {
    const cwd = library(
        ["make", "read", "hold", "write", "transfer", "fail"],
        `import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";
import { mark, pause } from "./Events";
class Token<T extends Clone> {
    value:T;
    constructor(value:owned<T>){ this.value=move(value); }
    @drop dispose(this:mut<Token<T>>):void { mark(); }
}
export function make(n:int32):Token<int32> { return new Token<int32>(n); }
export function read(t:Token<int32>):int32 { return t.value; }
export function hold(t:Token<int32>):int32 { pause(); return t.value; }
export function write(t:mut<Token<int32>>):void { t.value=11; }
export function transfer(t:owned<Token<int32>>):Token<int32> { return move(t); }
export function fail(t:owned<Token<int32>>):void { throw new Error("failure marker"); }`,
    );
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ name: "resources" }));
    writeFileSync(
        join(cwd, "src/Events.ts"),
        `import { attr, native } from "lang:attributes";
import { Events as Api } from "./Events.cs";
attr(native({binds:Api.Mark,thread:"any", requires:"nothing", fails:false}));
export declare function mark():void;
attr(native({binds:Api.Pause,thread:"any", requires:"nothing", fails:false}));
export declare function pause():void;`,
    );
    writeFileSync(
        join(cwd, "src/Events.cs"),
        `namespace resources;
public static class Events {
    public static int Calls;
    public static System.Action During = () => {};
    public static void Mark() => ++Calls;
    public static void Pause() => During();
}`,
    );
    run(
        cwd,
        `using resources;
class Probe {
    static void Forget() { _ = Api.Make(0); }
    static void Main() {
        Forget();
        GC.Collect();
        GC.WaitForPendingFinalizers();
        if (Events.Calls != 0) throw new Exception("finalizer");
        var x = Api.Make(5);
        void Conflict() {
            try { Api.Transfer(x); throw new Exception("concurrent move"); }
            catch (InvalidOperationException) {}
        }
        Events.During = () => {
            Conflict();
            if (!System.Threading.Tasks.Task.Run(Conflict).Wait(5000)) throw new Exception("lock held");
        };
        if (Api.Hold(x) != 5) throw new Exception("loan");
        Api.Write(ref x);
        using var y = Api.Transfer(x);
        if (Api.Read(y)!=11 || ReferenceEquals(x,y)) throw new Exception("transfer");
        try { Api.Read(x); throw new Exception("moved"); }
        catch (ObjectDisposedException e) when (e.ObjectName=="Token") {}
        x.Dispose();
        y.Dispose();
        y.Dispose();
        if (Events.Calls!=1) throw new Exception("release count");
        using var z = Api.Make(0);
        try { Api.Fail(z); throw new Exception("missing failure"); }
        catch (Exception e) when (e.Message.Contains("failure marker")) {}
        if (Events.Calls!=2) throw new Exception("failure cleanup");
    }
}`,
    );
});

test("finish obligations cannot become public records", () => {
    const cwd = library(
        ["make"],
        `import { finish } from "lang:classes";
class Work { @finish done(this:owned<Work>):void {} }
export function make():Work { return new Work(); }`,
    );
    assert.match(command(cwd, "check", 1), /CSHARP_EXPORT.*Work.*@finish.*wrapper/);
});

test("two libraries keep distinct owner types and release implementations", () => {
    const roots = ["one", "two"].map((name, i) => {
        const cwd = library(
            ["make", "read"],
            `import { drop } from "lang:classes";
class Resource {
    n:int32;
    constructor(n:int32) { this.n=n; }
    @drop end(this:mut<Resource>):void {}
}
export function make():Resource { return new Resource(${i + 1}); }
export function read(x:Resource):int32 { return x.n; }`,
        );
        writeFileSync(join(cwd, "package.json"), JSON.stringify({ name, version: "1.0.0" }));
        const project = join(cwd, "Example.csproj");
        writeFileSync(
            project,
            readFileSync(project, "utf8").replace(
                "<OutputType>Exe</OutputType>",
                `<OutputType>Library</OutputType><AssemblyName>${name}</AssemblyName>`,
            ),
        );
        command(cwd, "build");
        const manifest = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json")));
        return { project, owner: manifest.exports[0].type };
    });
    const cwd = temporaryDirectory("two libraries ");
    application(cwd);
    const client = join(cwd, "Example.csproj");
    writeFileSync(
        client,
        readFileSync(client, "utf8").replace(
            "</ItemGroup>",
            roots.map(row => `<ProjectReference Include="${row.project}"/>`).join("") + "</ItemGroup>",
        ),
    );
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using A=${roots[0].owner};
using B=${roots[1].owner};
class Probe {
    static void Main() {
        using var x=A.Make();
        using var y=B.Make();
        if (A.Read(x)!=1 || B.Read(y)!=2 || x.GetType()==y.GetType()) throw new System.Exception();
    }
}`,
    );
    const report = execFileSync("dotnet", ["run", "-c", "Release", "-p:BuildInParallel=false"], {
        cwd,
        timeout: 90000,
        encoding: "utf8",
    });
    assert.doesNotMatch(report, /warning [A-Z]+[0-9]+/);
});

test("a flat snapshot and an owned list can replace recursive data and a borrowed slice", () => {
    const cwd = library(
        ["snapshot", "values"],
        `
export type Snapshot = {id:int32,next:int32};
export function snapshot(n:int32):Snapshot { return {id:n,next:n+1}; }
export function values(x:Slice<int32>):int32[] { return [x[0]]; }`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        var s=Api.Snapshot(4);
        if (s.Id!=4 || s.Next!=5 || Api.Values([7])[0]!=7) throw new Exception();
    }
}`,
    );
});

test("owners containing loans and nested finish obligations stay inside Tsonic", () => {
    const borrowed = library(
        ["read"],
        `import { drop } from "lang:classes";
class View {
    n:borrow<int32,n>;
    constructor(n:int32){this.n=n;}
    @drop close(this:mut<View>):void {}
}
export function read(v:View):int32 {return v.n;}`,
    );
    assert.match(command(borrowed, "check", 1), /CSHARP_EXPORT.*View.*retain a Tsonic loan/);
    const nested = library(
        ["open"],
        `import { finish } from "lang:classes";
class Work { @finish done(this:owned<Work>):void {} }
export function open():Work|null {return new Work();}`,
    );
    assert.match(command(nested, "check", 1), /CSHARP_EXPORT.*Work.*@finish/);
});

test("a finishing wrapper returns data and keeps the provider type internal", () => {
    const cwd = library(
        ["run"],
        `import { finish } from "lang:classes";
import { Math } from "System";
class Work { @finish done(this:owned<Work>):void {} }
export function run(n:int32):int32 {
    const work = new Work();
    move(work).done();
    const pair = Math.DivRem(n, int32(5));
    return pair.first;
}`,
    );
    run(cwd, manifest => {
        assert.equal(manifest.exports[0].executor, null);
        return `class Probe { static void Main() { if(Api.Run(17)!=3) throw new Exception(); } }`;
    });
});

test("private state stays inaccessible and owned fields release with their enclosing class", () => {
    const cwd = library(
        ["make", "add", "item", "read", "update"],
        `import { Clone } from "lang:capabilities";
import { drop } from "lang:classes";

export class Counter implements Clone {
    private n:int32;
    constructor(n:int32){this.n=n;}
    next(this:mut<Counter>):int32 { this.n+=1; return this.n; }
}
class File { n:int32; constructor(n:int32){this.n=n;} @drop close(this:mut<File>):void {} }
class Database { file:File; constructor(){this.file=new File(17);} }
export class Data { n:int32; constructor(n:int32){this.n=n;} }
export function make():Counter { return new Counter(5); }
export function add(x:mut<Counter>):int32 { return x.next(); }
export function item():Database { return new Database(); }
export function read(x:Database):int32 { return x.file.n; }
export function update(x:mut<Data>):void { x.n+=1; }`,
    );
    run(cwd, manifest => {
        const data = manifest.exports[0].type.split(".").slice(0, -1).join(".") + ".Data";
        return `class Probe {
    static void Main() {
        var c = Api.Make();
        using (var lease = c) {
            if (Api.Add(ref c)!=6 || Api.Add(ref c)!=7) throw new Exception();
        }
        using var database = Api.Item();
        if (Api.Read(database)!=17) throw new Exception();
        var d = new ${data} { N=19 };
        Api.Update(ref d);
        if (d.N!=20) throw new Exception();
    }
}`;
    });
    const probe = join(cwd, "Probe.cs");
    writeFileSync(probe, readFileSync(probe, "utf8").replace("var c = Api.Make();", "var c = Api.Make(); _ = c.n;"));
    const denied = spawnSync("dotnet", ["build", "--no-restore", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
        encoding: "utf8",
    });
    assert.equal(denied.status, 1);
    assert.match(denied.stdout, /CS1061.*Counter.*'n'/);
});

test("a compiled public client keeps its named result type after an earlier export is added", () => {
    for (const pkg of ["", "pkg"]) {
        const space = pkg ? "Pkg" : "Unnamed";
        let client;
        for (const more of [false, true]) {
            const names = more ? ["earlier", "f"] : ["f"];
            const cwd = library(
                names,
                (more ? "export function earlier():{other:boolean} {return {other:true};}\n" : "") +
                    "export function f():{n:int32} {return {n:1};}",
            );
            writeFileSync(join(cwd, "package.json"), JSON.stringify({ name: pkg, version: more ? "1.1.0" : "1.0.0" }));
            run(cwd, manifest => {
                const owner = manifest.exports.find(row => row.name === "f").type;
                assert.equal(owner, space + ".Main");
                const record = manifest.types.find(t => t.parts.includes("N: int"));
                assert.ok(record);
                const source = `class Client {
    static void Main() {
        ${space}.${record.name} value = ${owner}.F();
        if (value.N != 1) throw new Exception();
    }
}`;
                if (client === undefined) {
                    client = source;
                }
                assert.equal(source, client);
                return client;
            });
        }
    }
});

test("public ref arguments keep their original field and array element through callback and cleanup", () => {
    const cwd = library(["plain", "closure", "field", "cleanup", "read"], locations.program);
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ name: "locations" }));
    writeFileSync(
        join(cwd, "src/Events.ts"),
        `import { attr, native } from "lang:attributes";
import { Events as ProviderApi } from "./Events.cs";
attr(native({binds:ProviderApi.pause,thread:"any", requires:"nothing", fails:false}));
export declare function pause():void;`,
    );
    writeFileSync(join(cwd, "src/Events.cs"), locations.provider);
    run(cwd, locations.client);
    const code = moduleSource(cwd);
    assert.doesNotMatch(code, /\b(?:unsafe|fixed|Unsafe|GCHandle|NativeMemory|AsPointer)\b/);
});

test("changing just an empty exit's destination breaks the client trace", () => {
    const cwd = library(
        ["count"],
        `export function count(stop:boolean):int32 {
        let n:int32 = 0;
        for (let i:int32 = 0; i < 3; i += 1) {
            n += 1;
            if (stop) break;
            else continue;
        }
        return n;
    }`,
    );
    run(
        cwd,
        `class Probe {
        static int Main() => Api.Count(true) == 1 && Api.Count(false) == 3 ? 0 : 23;
    }`,
    );
    const root = join(cwd, "out/csharp");
    const { files } = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
    let changed = false;
    for (const path of files.filter(file => file.startsWith("generated/"))) {
        const full = join(root, path);
        const text = readFileSync(full, "utf8");
        if (!/\bCount\(bool stop\)/.test(text)) {
            continue;
        }
        assert.match(text, /for \(int i = 0; i < 3; i\+\+\)/);
        assert.doesNotMatch(text, /goto nextIteration/);
        const step = text.match(/\bcontinue;/);
        if (!step) {
            continue;
        }
        const modified = text.replace(step[0], "break;");
        writeFileSync(full, modified);
        changed = true;
        break;
    }
    assert.ok(changed, "missing explicit continue");
    const wrong = spawnSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
        encoding: "utf8",
    });
    assert.equal(wrong.status, 23, wrong.stdout + wrong.stderr);
});

test("only a selected signature demands the provider of an otherwise unused Holder", () => {
    const cwd = library(
        ["run"],
        `import { Holder } from "./edge";
export function run(): int32 { return 42; }
export function discarded(x: Holder<int32>): void {}
function inside(x: Holder<int32> | null): void {}
export function reach(): void { inside(null); }`,
    );
    writeFileSync(
        join(cwd, "src/edge.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({category:"owner",release:"platform"}));
export declare class Holder<T> { private data: T[]; }`,
    );
    run(cwd, `class Probe { static void Main() { if (Api.Run() != 42) throw new Exception(); } }`);
    // Later SDK inspection must see a plain consumer without a dependency on generated exports.
    writeFileSync(join(cwd, "Probe.cs"), "class Probe { static void Main() {} }");
    const select = name =>
        writeFileSync(
            join(cwd, "tsonic.json"),
            JSON.stringify({ targets: { csharp: { exports: { "src/main.ts": ["run", name] } } } }),
        );
    for (const name of ["discarded", "reach"]) {
        select(name);
        assert.match(command(cwd, "build", 1), /CSHARP_LINK.*No native binding for Holder.*\.cs file explicitly/);
    }
    writeFileSync(
        join(cwd, "src/edge.cs"),
        "namespace ProbeLibrary; public static class edge { public sealed class Holder<T> : System.IDisposable { public void Dispose() {} } }",
    );
    assert.match(command(cwd, "build", 1), /CSHARP_LINK.*No native binding for Holder.*\.cs file explicitly/);
    writeFileSync(
        join(cwd, "src/edge.ts"),
        `import { attr, native } from "lang:attributes";
import { edge_Holder as NativeHolder } from "./edge.cs";
attr(native({binds:NativeHolder,category:"owner",release:"platform"}));
export declare class Holder<T> { private data: T[]; }`,
    );
    // Binding succeeds now. Only the public signature exposes the opaque type.
    select("discarded");
    assert.match(command(cwd, "build", 1), /CSHARP_EXPORT.*discarded.*parameter x.*Holder/);
    select("reach");
    command(cwd, "build");
});

test("a refused projection uses the selected value export and keeps its field path", () => {
    const body = "export function f(p: { cb: (x:int32)=>int32 }):int32 { return p.cb(1); }";
    const alias = 'export { f as read } from "./lib.js";';
    for (const [name, source, row, column] of [
        ["f", body, 1, body.indexOf("f(") + 1],
        ["read", "export type read = int32;\n" + alias, 2, alias.indexOf("read") + 1],
        ["f", '\n\nexport * from "./lib.js";', 3, 1],
    ]) {
        const cwd = library([name], source);
        if (source !== body) {
            writeFileSync(join(cwd, "src/lib.ts"), body);
        }
        const report = command(cwd, "check", 1);
        assert.ok(report.includes("main.ts:" + row + ":" + column + " CSHARP_EXPORT "), report);
        assert.match(report, /CSHARP_EXPORT.*parameter p\.cb.*immediate delegate/);
    }
});

test("public parameters keep their names without shadowing the conversion body", () => {
    const cwd = library(
        ["show", "update"],
        `
export function show(result: string, M0: int32, params: int32, Encoded_x: int32, $x: int32): string {
    return result + "-" + \`\${M0 + params + Encoded_x + $x}\`;
}
export function update(Text: mut<int32>, a0: int32): void { Text += a0; }`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        var value = Api.Show(@params:3, x:5, m0:2, result:"sum",
            encodedX:4);
        if (value != "sum-14") throw new Exception(value);
        int n = 9;
        Api.Update(a0:5, text:ref n);
        if (n != 14) throw new Exception("ref");
    }
}`,
    );
});

test("dispatch forwards the same mutable location to a storing arm and an ordinary arm", () => {
    const cwd = library(
        ["dispatchBoth"],
        `class Counter { n: int32; constructor(n: int32) { this.n = n; } }
class Held {
    ref: mut<Counter, item>;
    constructor(item: mut<Counter>) { this.ref = item; }
}
interface Step { step(item: mut<Counter>): void; }
class Direct implements Step {
    step(item: mut<Counter>): void { item.n += 2; }
}
class Stored implements Step {
    step(item: mut<Counter>): void {
        let held = new Held(item);
        held.ref.n += 5;
    }
}
function act(step: Step, item: mut<Counter>): void { step.step(item); }
export function dispatchBoth(): int32 {
    let item = new Counter(3);
    act(new Direct(), item);
    act(new Stored(), item);
    return item.n;
}`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        if (Api.DispatchBoth() != 10) throw new Exception("lost write");
    }
}`,
    );
});

test("a list converts its inserted arms and lends union elements to a read loop", () => {
    const cwd = library(
        ["total"],
        `class Numbered {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
export function total(): int32 {
    let values: (Numbered | null)[] = [];
    values.push(new Numbered(7));
    values.push(null);
    values.insert(1, new Numbered(12));
    let sum: int32 = 0;
    for (const item of values) {
        if (item !== null) { sum += item.n; }
    }
    return sum;
}`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        if (Api.Total() != 19) throw new Exception("union");
    }
}`,
    );
});

test("a returned loan excludes a local argument and an owned receiver initializes its home", () => {
    const cwd = library(
        ["consume"],
        `class Count {
    n: int32;
    constructor(n: int32) { this.n = n; }
    take(this: owned<Count>): int32 { return this.n; }
}
function select(item: Count, other: mut<Count>): borrow<Count, item> {
    other.n += 1;
    return item;
}
function pass(item: Count): borrow<Count, item> {
    let scratch = new Count(1);
    return select(item, scratch);
}
export function consume(): int32 {
    const value = new Count(8);
    const first = pass(value).n;
    return first + move(value).take();
}`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        if (Api.Consume() != 16) throw new Exception("receipt");
    }
}`,
    );
});

test("a named conditional owner ends once on both paths", () => {
    const cwd = library(
        ["ends"],
        `import { drop } from "lang:classes";
class Log { n: int32; constructor() { this.n = 0; } }
class Mark {
    log: mut<Log, log>;
    constructor(log: mut<Log>) { this.log = log; }
    @drop end(this: mut<Mark>): void { this.log.n += 1; }
}
function finish(mark: owned<Mark>): void {}
export function ends(early: boolean): int32 {
    let log = new Log();
    {
        const mark = new Mark(log);
        if (early) { finish(move(mark)); }
    }
    return log.n;
}`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        if (Api.Ends(false) != 1 || Api.Ends(true) != 1) throw new Exception("end");
    }
}`,
    );
});

test("a conditional reference with arm-local calls keeps the selected field", () => {
    const cwd = library(
        ["check"],
        `class Part {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
class Parts {
    data: Part[];
    constructor() { this.data = [new Part(7), new Part(13)]; }
    at(i: uint32): borrow<Part, this> { return this.data[i]; }
}
function pick(xs: Parts, first: boolean): borrow<int32, xs> {
    return first ? xs.at(0).n : xs.at(1).n;
}
function read(n: int32): int32 { return n; }
export function check(first: boolean): int32 {
    const xs = new Parts();
    const left = pick(xs, first);
    const right = read(first ? xs.at(1).n : xs.at(0).n);
    return left * 100 + right;
}`,
    );
    run(
        cwd,
        `class Probe {
    static void Main() {
        if (Api.Check(true) != 713 || Api.Check(false) != 1307) throw new Exception("selected field");
    }
}`,
    );
});

test("imported hosts do not hide runtime names and generic members use their emitted file", () => {
    const cwd = temporaryDirectory("csharp product home ");
    command(cwd, "new");
    application(cwd);
    const src = join(cwd, "src");
    for (const folder of ["model", "platform", "records"]) {
        mkdirSync(join(src, folder), { recursive: true });
    }
    writeFileSync(join(src, "platform/text.ts"), 'export function word(): string { return "green"; }');
    writeFileSync(join(src, "platform/data.ts"), "export type Data = { name: string };");
    writeFileSync(join(src, "model/item.ts"), "export type Item = { value: int32 };");
    writeFileSync(
        join(src, "records/holder.ts"),
        `export class Holder<T> {
    item: T;
    constructor(item: owned<T>) { this.item = move(item); }
    first(): borrow<T, this> { return this.item; }
}`,
    );
    writeFileSync(
        join(src, "main.ts"),
        `import { word } from "./platform/text";
import { Data } from "./platform/data";
import { Item } from "./model/item";
import { Holder } from "./records/holder";
function label(data: Data, text: string): string { return data.name + text; }
function open(value: Holder<Item>): int32 { return value.first().value; }
export function main(): void {
    const data: Data = { name: "leaf" };
    const item: Item = { value: 21 };
    const holder = new Holder<Item>(move(item));
    if (label(data, word()) !== "leafgreen" || open(holder) !== 21) throw new Error("lookup");
}`,
    );
    command(cwd, "build");
    const out = join(cwd, "out/csharp/generated/project");
    const main = readFileSync(join(out, "Main.cs"), "utf8");
    assert.match(main, /string Label\(/);
    assert.match(main, /using global::Platform;/);
    const holder = readFileSync(join(out, "Records/Holder.cs"), "utf8");
    // One definition serves every application, so it names none of them.
    assert.doesNotMatch(holder, /\bModel\b/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});
