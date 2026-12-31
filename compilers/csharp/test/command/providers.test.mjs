import { application, markedSource, moduleSource, sdkTargets } from "../support/project.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";

function invoke(cwd, action, status) {
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [entry, action], { cwd, encoding: "utf8" });
    if (result.error) {
        throw result.error;
    }
    const report = result.stdout + result.stderr;
    assert.equal(result.status, status, report);
    return report;
}

test("native value receivers use the original fields and named constructor result", () => {
    const cwd = temporaryDirectory("native value ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Point } from "./point";
export function main(): void {
    const point = new Point(4, 5);
    let other = point;
    other.x = 8;
    if (point.sum() !== 9 || other.sum() !== 13) throw new Error("point");
}`,
    );
    writeFileSync(
        join(cwd, "src/point.ts"),
        `import { Copy } from "lang:capabilities";
import { attr, native } from "lang:attributes";
import { point_Point as NativePoint } from "./point.cs";
attr(native({binds:NativePoint,category:"value"}), {constructor:native({thread:"any",requires:"nothing"}),
    sum:native({thread:"any",requires:"nothing",receiver:{escapes:"no"}})});
export declare class Point implements Copy {
    x: int32;
    y: int32;
    constructor(x: int32, y: int32);
    sum(): int32;
}`,
    );
    writeFileSync(
        join(cwd, "src/point.cs"),
        `public static class point {
    public struct Point(int a, int b) {
        public int x = a;
        public int y = b;
        public readonly int sum() => x + y;
    }
}`,
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 60000 });
});

test("same module and member names in two provider packages stay distinct", () => {
    const cwd = temporaryDirectory("two providers ");
    invoke(cwd, "new", 0);
    application(cwd, { restore: false });
    const project = join(cwd, "Example.csproj");
    const dependencies = { "@tsonic/common": "*" };
    const references = [];
    for (const [prefix, name, value] of [
        ["one", "one-lib", 1],
        ["two", "two-lib", 2],
    ]) {
        const lib = join(cwd, "node_modules", name);
        mkdirSync(join(lib, "src"), { recursive: true });
        dependencies[name] = "1.0.0";
        writeFileSync(join(lib, "package.json"), JSON.stringify({ name, version: "1.0.0" }));
        writeFileSync(join(lib, "tsonic.json"), JSON.stringify({ name: prefix + ":", targets: ["csharp"] }));
        writeFileSync(
            join(lib, name + ".csproj"),
            '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net11.0</TargetFramework></PropertyGroup></Project>',
        );
        writeFileSync(
            join(lib, "src/index.ts"),
            `import { attr, native } from "lang:attributes";
import { index as ProviderApi } from "./index.cs";
attr(native({binds:ProviderApi.answer,thread:"any", requires:"nothing", fails:false}));
export declare function answer(): int32;`,
        );
        writeFileSync(
            join(lib, "src/index.cs"),
            `namespace ${prefix}_lib;
public static class index { public static int answer() => ${value}; }`,
        );
        references.push(`<ProjectReference Include="node_modules/${name}/${name}.csproj" />`);
    }
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ dependencies }));
    writeFileSync(
        project,
        readFileSync(project, "utf8").replace("</ItemGroup>", references.join("\n") + "</ItemGroup>"),
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { answer as left } from "one:index";
import { answer as right } from "two:index";
export function main(): void { if (left() !== 1 || right() !== 2) throw new Error("collision"); }`,
    );
    execFileSync("dotnet", ["restore", "Example.csproj", "-m:1"], { cwd, timeout: 60000 });
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--no-restore", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("managed task arrays retain each handle until its list is released", () => {
    const cwd = temporaryDirectory("managed array ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { read, value } from "./entries";
export async function main(): Task<void> {
    const items = await read();
    if (items.len() !== 2 || value(items[0]) !== 5 || value(items[1]) !== 8) throw new Error("handles");
}`,
    );
    writeFileSync(
        join(cwd, "src/entries.ts"),
        `import { Copy } from "lang:capabilities";
import { attr, native } from "lang:attributes";
import { entries as Api, entries_Entry as NativeEntry } from "./entries.cs";
attr(native({binds:NativeEntry,category:"handle",identity:true}), {constructor:native({thread:"program",requires:"nothing",fails:false})});
export declare class Entry implements Copy { private constructor(i: int32); }
attr(native({binds:Api.read,thread:"program", requires:"nothing", fails:false}));
export declare function read(): Task<Entry[]>;
attr(native({binds:Api.value,thread:"program", requires:"nothing", fails:false}));
export declare function value(item: Entry): int32;`,
    );
    writeFileSync(
        join(cwd, "src/entries.cs"),
        `using System.Threading.Tasks;
public static class entries {
    public sealed class Entry(int i) { public int Value => i; }
    public static Task<Entry[]> read() => Task.FromResult(new Entry[] { new Entry(5), new Entry(8) });
    public static int value(Entry item) => item.Value;
}`,
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 60000 });
});

test("a native overload keeps its C# name when the first declaration is unused", () => {
    const cwd = temporaryDirectory("selected overload ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { tag } from "./tags";
export function main(): void { if (tag(7) !== "second") throw new Error("wrong overload"); }`,
    );
    writeFileSync(
        join(cwd, "src/tags.ts"),
        `import { attr, native } from "lang:attributes";
import { tags as Api } from "./tags.cs";
attr(native({binds:Api.tag,thread:"any",requires:"nothing"}), {v:native({escapes:"no"})});
export declare function tag(v: string): string;
attr(native({binds:Api.tag,thread:"any",requires:"nothing"}));
export declare function tag(v: int32): string;`,
    );
    writeFileSync(
        join(cwd, "src/tags.cs"),
        `public static class tags {
    public static string tag(string v) => "first";
    public static string tag(int v) => "second";
}`,
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 60000 });
});

test("borrowed text and bytes support span and copy signatures", () => {
    const cwd = temporaryDirectory("native spans ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { view, copy, unit } from "./units";
export function main(): void {
    const bytes: uint8[] = [7, 8];
    let text = "x";
    text += "😀";
    if ((unit(text, 0) ?? 0) !== 120 || (unit(text, 1) ?? 0) !== 128512 || unit(text, 2) !== null || unit(text, 3) !== null) throw new Error("scalar");
    if (view("😀", bytes) !== 10 || copy("😀", bytes) !== 10 || bytes[1] !== 8) throw new Error("conversion");
}`,
    );
    const units = operation => `
attr(native({binds:Api.${operation},thread:"any",requires:"nothing",fails:false}),
    {text:native({escapes:"no"}),bytes:native({escapes:"no"})});`;
    writeFileSync(
        join(cwd, "src/units.ts"),
        `import { attr, native } from "lang:attributes";
import { units as Api } from "./units.cs";
attr(native({binds:Api.unit,thread:"any",requires:"nothing",fails:false}),
    {text:native({escapes:"no"}),offset:native({escapes:"no"})});
export declare function unit(text: string, offset: uint32): uint32 | null;
${units("view")}
export declare function view(text: string, bytes: uint8[]): int32;
${units("copy")}
export declare function copy(text: string, bytes: uint8[]): int32;`,
    );
    writeFileSync(
        join(cwd, "src/units.cs"),
        `using System;
public static class units {
    public static uint? unit(ReadOnlySpan<char> text, uint offset) =>
        offset < text.Length && System.Text.Rune.DecodeFromUtf16(text[(int)offset..], out var rune, out _) == System.Buffers.OperationStatus.Done
            ? (uint)rune.Value : null;
    public static int view(ReadOnlySpan<char> text, ReadOnlySpan<byte> bytes) => text.Length + bytes[1];
    public static int copy(string text, byte[] bytes) {
        int n = text.Length + bytes[1];
        bytes[1] = 0;
        return n;
    }
}`,
    );
    invoke(cwd, "build", 0);
    assert.match(moduleSource(cwd), /\.@?unit\(new global::Tsonic\.Runtime\.Text\.Input\(a0\), a1\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 60000 });
});

test("nonthrowing native task creation can deliver a failure", () => {
    const cwd = temporaryDirectory("native failure ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { read } from "./io";
export async function main(): Task<void> {
    try { await read(); } catch (error) {
        if (error.message === "missing") return;
    }
    throw new Error("expected missing");
}`,
    );
    writeFileSync(
        join(cwd, "src/io.ts"),
        `import { attr, native } from "lang:attributes";
import { io as ProviderApi } from "./io.cs";
attr(native({binds:ProviderApi.read,thread:"program", requires:"nothing", fails:false}));
export declare function read(): Task<void>;`,
    );
    writeFileSync(
        join(cwd, "src/io.cs"),
        `using System.Threading.Tasks;
public static class io {
    public static Task read() => Task.FromException(new System.IO.IOException("missing"));
}`,
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 60000 });
});

test("text replacement keeps aliases and retains the destination on a failing suffix", () => {
    const cwd = temporaryDirectory("text replacement ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `class Writer {
    text: string;
    constructor() { this.text = "left"; }
    append(this: mut<Writer>, suffix: string): void { this.text += suffix; }
}
function fail(): string { throw new Error("suffix"); }
export function main(): void {
    let text = "a";
    text += "b";
    const saved = text;
    text = text + text;
    if (saved !== "ab" || text !== "abab") throw new Error("alias");
    let writer = new Writer();
    writer.append(text);
    try { writer.text += fail(); } catch (error) {
        if (error.message === "suffix" && writer.text === "leftabab") return;
    }
    throw new Error("overwritten");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.match(code, /Text\.Extend\(ref /);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 60000 });
});

test("nested native values preserve field order for owned and borrowed inputs and results", () => {
    const cwd = temporaryDirectory("native nested ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { make, read, consume } from "./pairs";
export function main(): void {
    const pair = make();
    if (pair.a.x !== 1 || pair.a.y !== 2 || pair.b.x !== 3 || pair.b.y !== 4) throw new Error("result");
    if (read(pair) !== 1234 || consume(pair) !== 4321) throw new Error("argument");
}`,
    );
    writeFileSync(
        join(cwd, "src/pairs.ts"),
        `import { Copy } from "lang:capabilities";
import { attr, native } from "lang:attributes";
attr(native({category:"value"}));
export declare class Point implements Copy {
    readonly x: int32;
    readonly y: int32;
}
attr(native({category:"value"}));
export declare class Pair implements Copy {
    readonly a: Point;
    readonly b: Point;
}
import { pairs as Api } from "./pairs.cs";
attr(native({binds:Api.make,thread:"any",requires:"nothing"}));
export declare function make(): Pair;
attr(native({binds:Api.read,thread:"any",requires:"nothing"}), {pair:native({escapes:"no"})});
export declare function read(pair: Pair): int32;
attr(native({binds:Api.consume,thread:"any",requires:"nothing"}));
export declare function consume(pair: owned<Pair>): int32;`,
    );
    writeFileSync(
        join(cwd, "src/pairs.cs"),
        `public static class pairs {
    public static ((int,int),(int,int)) make() => ((1,2),(3,4));
    public static int read(((int x,int y) a,(int x,int y) b) p) => 1000*p.a.x+100*p.a.y+10*p.b.x+p.b.y;
    public static int consume(((int x,int y) a,(int x,int y) b) p) => p.a.x+10*p.a.y+100*p.b.x+1000*p.b.y;
}`,
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("adjacent ready waits return their values and an escaping failure keeps its timing", () => {
    const cwd = temporaryDirectory("immediate waits ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `async function one(n: int32): Task<int32> { return n % 7; }
async function two(n: int32): Task<int32> { return await one(n) + 1; }
async function three(n: int32): Task<int32> { return await two(n) + 1; }
async function fail(): Task<int32> { throw new Error("stored"); }
async function later(): Task<int32> { return await fail(); }
export async function main(): Task<void> {
    const pending = later();
    if (await three(12) !== 7) throw new Error("direct");
    try { await move(pending); } catch (error) {
        if (error.message === "stored") return;
    }
    throw new Error("missing failure");
}`,
    );
    invoke(cwd, "build", 0);
    // A body that never waits returns an ended job without its own state machine.
    assert.match(moduleSource(cwd), /internal static Job<[^\n]* one\(int n\)\s*\{[^}]*Task\.FromResult\(/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("the installed driver needs a restored graph even when main has no imports", () => {
    const cwd = temporaryDirectory("evaluated property ");
    invoke(cwd, "new", 0);
    application(cwd, { restore: false });
    writeFileSync(join(cwd, "src/main.ts"), "export function main(): void {}");
    const path = join(cwd, "Example.csproj");
    const project = readFileSync(path, "utf8");
    writeFileSync(path, project.replace("net11.0", "$(TestTarget)"));
    const target = value =>
        writeFileSync(
            join(cwd, "Directory.Build.props"),
            `<Project><PropertyGroup><TestTarget>${value}</TestTarget></PropertyGroup></Project>`,
        );
    target("net8.0");
    for (const action of ["check", "build"]) {
        const failure = invoke(cwd, action, 1);
        assert.match(failure, /CSHARP_VERSION/);
        assert.match(failure, /net8\.0/);
    }
    target("net11.0");
    for (const action of ["check", "build"]) {
        assert.match(invoke(cwd, action, 1), /CSHARP_PROJECT.*project\.assets\.json.*dotnet restore/);
        assert.ok(!existsSync(join(cwd, "obj/project.assets.json")));
    }
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers"], { cwd, timeout: 60000 });
    invoke(cwd, "check", 0);
    invoke(cwd, "build", 0);
    const manifest = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json")));
    assert.deepEqual(manifest.framework, { target: "net11.0", sdk: "11.0.100", referencePack: "11.0.0" });
});

test("each explicit clone of a shared list element runs once, including the throwing call", () => {
    const cwd = temporaryDirectory("shared access ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Arc } from "common:arc";
function read(item: owned<Arc<int32>>): int32 { return item.value; }
function offset(item: owned<Arc<int32>>): int32 { return item.value + 1; }
function checked(item: owned<Arc<int32>>): int32 {
    const value = item.value;
    if (value === 3) throw new Error("three");
    return value;
}
function arm(i: int32): int32 | boolean { return (i & 3) === 0 ? true : i & 15; }
export function main():void {
    const items = [new Arc<int32>(2), new Arc<int32>(3)];
    let i: int32 = 1;
    const v = read(items[uint32(i)].clone());
    const choice = arm(v);
    if (!is<int32>(choice) || choice !== 3) throw new Error("bad");
    if (offset(items[uint32(i)].clone()) !== 4) throw new Error("offset");
    try { checked(items[uint32(i)].clone()); } catch (e) { if (e.message === "three") return; }
    throw new Error("missing failure");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.equal(code.match(/\(items\.Element\(\(uint\)\w+\)\.clone\(\)\)/g)?.length, 3);
    assert.equal(code.match(/\.clone\(\)/g)?.length, 3);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

function projectedReader(code) {
    return code
        .split(/internal (?:static |readonly )?bool /)
        .map(part => part.split("\n    }")[0])
        .find(part => part.includes(".Tag is"));
}

test("a twice-read union and an unchanged field of plain records are read without a copy call or a loan", () => {
    const cwd = temporaryDirectory("projected reads ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { byteCount } from "common:text";
type Part = { name: string };
type Container = { part: Part, value: Part | boolean };
function length(a: Part): uint32 { return a.name.byteCount(); }
function check(x: Container): boolean {
    const left = x.value;
    return is<Part>(left) && length(left) === length(x.part);
}
function explicit(x: Container): uint32 { return length(x.part.clone()); }
export function main(): void {
    const x: Container = { part: {name:"ok"}, value: {name:"hi"} };
    if (!check(x) || explicit(x) !== 2) throw new Error("bad");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    const method = projectedReader(code);
    assert.equal(method.match(/\bx\.part\b/g)?.length, 1);
    assert.doesNotMatch(code, /\.(?:Copy|clone)\(\)|Loan\.Of/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("plain loop producers use CLR iterator locals and keep values across yield", () => {
    const cwd = temporaryDirectory("plain iterator ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Sequence } from "lang:sequences";
function* filtered(count: owned<int32>): Sequence<int32> {
    for (let i: int32 = 0; i < count; i += 1) if (i % 3 !== 0) yield i;
}
export function main(): void {
    let total: int32 = 0;
    for (const item of filtered(10)) total += item;
    if (total !== 27) throw new Error("missing value");
    for (const item of filtered(3)) { if (item !== 1) throw new Error("first"); break; }
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.match(code, /IEnumerator<int> Items\d+\(/);
    assert.match(code, /for \(int i = 0; i < count; i\+\+\)[^]*?yield return i;/);
    assert.match(code, /foreach \(int item in /);
    assert.doesNotMatch(code, /Owner\.Create<Slots>|Interrupted/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("a guarded owner has storage before its first loop assignment and stored loan", () => {
    const cwd = temporaryDirectory("guarded owner ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `class Pending {
    readonly parts: int32[];
    constructor(n: int32) { this.parts = [n]; }
}
class Reader {
    private readonly target: borrow<Pending, source>;
    constructor(source: Pending) { this.target = source; }
    read(): int32 { return this.target.parts[0]; }
}
export function main(): void {
    let current: Pending;
    let n: int32 = 0;
    while (true) {
        n += 1;
        current = new Pending(n);
        const reader = new Reader(current);
        if (reader.read() !== n) throw new Error("wrong owner");
        if (n === 2) break;
    }
    if (current.parts[0] !== 2) throw new Error("wrong last owner");
}`,
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("a local union field loan tests its tag without a heap snapshot", () => {
    const cwd = temporaryDirectory("direct union field ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `class Row {
    readonly shape: string | int32 | boolean;
    constructor(shape: string | int32 | boolean) { this.shape = shape; }
    kind(): int32 {
        const view: borrow<string | int32 | boolean> = this.shape;
        if (is<string>(view)) return 1;
        if (is<boolean>(view)) return 2;
        return view;
    }
}
function codeOf(row: Row): int32 {
    const item = row.shape;
    if (is<string>(item)) return 3;
    if (is<boolean>(item)) return 4;
    return item;
}
export function main(): void {
    const a = new Row(7);
    const b = new Row(false);
    const c = new Row("text");
    if (a.kind() !== 7 || b.kind() !== 2 || c.kind() !== 1) throw new Error("view");
    if (codeOf(a) !== 7 || codeOf(b) !== 4 || codeOf(c) !== 3) throw new Error("tag");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.match(code, /ref readonly \w+ view = ref this\.shape;/);
    assert.doesNotMatch(code, /Snapshot\(this\.shape\)/);
    assert.doesNotMatch(code, /item switch \{[^\n]*\}\.Tag/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("testing the remaining arms of a borrowed union does not copy a move-only payload", () => {
    const cwd = temporaryDirectory("borrowed union tags ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `class Pending {
    readonly parts: int32[];
    constructor() { this.parts = [7]; }
}
function classify(subject: string | boolean | Pending): int32 {
    const value: borrow<string | boolean | Pending> = subject;
    if (is<string>(value)) return 1;
    if (is<boolean>(value)) return 2;
    return value.parts[0];
}
export function main(): void {
    const pending: string | boolean | Pending = new Pending();
    if (classify(pending) !== 7 || classify(true) !== 2 || classify("a") !== 1) throw new Error("wrong tag");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.doesNotMatch(code, /\.Read\(value\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("captured and suspended union field loans keep their descriptors", () => {
    const cwd = temporaryDirectory("retained union field ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `class Row {
    readonly shape: string | int32 | boolean;
    constructor(shape: string | int32 | boolean) { this.shape = shape; }
}
function captured(row: Row): origins<() => boolean, row> {
    const saved: borrow<string | int32 | boolean> = row.shape;
    return (): boolean => is<boolean>(saved);
}
async function step(): Task<void> {}
async function later(row: owned<Row>): Task<boolean> {
    const pending: borrow<string | int32 | boolean> = row.shape;
    await step();
    return is<int32>(pending);
}
export async function main(): Task<void> {
    const a = new Row(true);
    const b = new Row(19);
    const observe = captured(a);
    if (!observe() || !await later(move(b)) || await later(new Row(true))) throw new Error("retained union");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.doesNotMatch(code, /ref readonly \w+ (saved|pending) = ref /);
    assert.match(code, /UnionLoan saved\b/);
    assert.match(code, /UnionLoan pending\b/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("a handle lends its field by ref and only a saved loan keeps the projection", () => {
    const cwd = temporaryDirectory("handle fields ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Allocation } from "common:allocation";
import { Cell } from "common:cell";
import { Rc } from "common:rc";
import { drop } from "lang:classes";
import { unsafe } from "lang:unsafe";

class Item {
    log: Rc<Cell<int32>>;
    n: int32;
    constructor(log: Rc<Cell<int32>>) { this.log = log.clone(); this.n = 17; }
    @drop end(this: mut<Item>): void { this.log.value.set(this.n); }
}

class Saved {
    item: borrow<Item, input>;
    constructor(input: Allocation<uint32, Item>) {
        this.item = unsafe(() => input.value());
    }
}

function read(item: Item): int32 {
    if (item.log.value.get() !== 0) throw new Error("released before read");
    return item.n;
}

function confined(log: Rc<Cell<int32>>): int32 {
    return read(new Rc<Item>(new Item(log)).value);
}

function later(fail: boolean): int32 {
    if (fail) throw new Error("argument");
    return 1;
}

function consume(item: Item, extra: int32): void {
    if (item.log.value.get() !== 0) throw new Error("released before failure");
    throw new Error("callee");
}

function failing(log: Rc<Cell<int32>>, fail: boolean): void {
    log.value.set(0);
    try {
        consume(new Rc<Item>(new Item(log)).value, later(fail));
    } catch (error) {
        if (error.message !== (fail ? "argument" : "callee")) throw new Error("wrong fault");
        if (log.value.get() !== 17) throw new Error("missing release");
    }
}

function check(input: Allocation<uint32, Item>): void {
    const kept = new Saved(input);
    if (read(kept.item) !== 17 || read(unsafe(() => input.value())) !== 17) {
        throw new Error("wrong item");
    }
}

export function main(): void {
    const log = new Rc<Cell<int32>>(new Cell<int32>(0));
    if (confined(log) !== 17 || log.value.get() !== 17) throw new Error("last release");
    failing(log, true);
    failing(log, false);
    log.value.set(0);
    const item = unsafe(() => new Allocation<uint32, Item>(0, new Item(log)));
    check(item);
    const retired = unsafe(() => item.take());
    const header = unsafe(() => item.release());
}
`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    const accessor = /internal static ref Item (N\d+)\([^\n]+\)\s*\{\s*return ref a0\.@value\(\);/.exec(code);
    assert.ok(accessor, "native field accessor returns its actual place");
    assert.ok(code.includes(`Loan.From(input.Value, CompilerServices.${accessor[1]})`));
    assert.ok(code.includes(`CompilerServices.${accessor[1]}(input.Value)`));
    assert.doesNotMatch(code, /Loan\.From\([^\n]+=> ref [^\n]+\.@header\(\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("narrowed union loans read the receiver and the argument once each", () => {
    const cwd = temporaryDirectory("loan arguments ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Copy } from "lang:capabilities";
class A implements Copy {
    readonly name: string;
    constructor(value: string) { this.name = value; }
    same(other: A): boolean { return this.name === other.name; }
}
class Kind implements Copy {
    readonly subject: A | boolean;
    constructor(subject: A | boolean) { this.subject = subject; }
    same(other: Kind): boolean {
        const left: borrow<A | boolean> = this.subject;
        const right: borrow<A | boolean> = other.subject;
        if (is<A>(left)) return is<A>(right) && left.same(right);
        return is<boolean>(right) && left === right;
    }
}
export function main(): void {
    const a = new Kind(new A("a"));
    const b = new Kind(new A("b"));
    if (a.same(b) || !a.same(a) || a.same(new Kind(false))) throw new Error("bad");
    if (!new Kind(true).same(new Kind(true))) throw new Error("bool");
}`,
    );
    invoke(cwd, "build", 0);
    const method = projectedReader(moduleSource(cwd));
    const payload = method.match(/left\.Tag is ([1-9]\d*)U/)[1];
    assert.match(method, /ref readonly \w+ left = ref this\.subject;/);
    assert.match(method, /ref readonly \w+ right = ref other\.subject;/);
    for (const name of ["left", "right"]) {
        assert.equal(method.split(name + ".Data.a" + payload).length - 1, 1, method);
    }
    assert.doesNotMatch(method, /\.(?:Copy|clone)\(/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("public native fields must match at the declaration and private containment can be absent", () => {
    const cwd = temporaryDirectory("native fields ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Point } from "./point";
export function main(): void {
    const p = new Point(4);
    if (p.x !== 4) throw new Error("point");
}`,
    );
    writeFileSync(
        join(cwd, "src/point.ts"),
        `import { Copy } from "lang:capabilities";
import { attr, native } from "lang:attributes";
import { point_Point as NativePoint } from "./point.cs";
attr(native({binds:NativePoint,category:"value"}), {constructor:native({thread:"any",requires:"nothing"})});
export declare class Point implements Copy {
    x: int32;
    private holds: int32;
    constructor(x: int32);
}`,
    );
    const supply = field =>
        writeFileSync(
            join(cwd, "src/point.cs"),
            `using Number = System.Int32;
public static class point {
    public struct Point(int a) {
        // public int x = a;
        ${field}
    }
}`,
        );
    for (const [field, action, reason] of [
        ["public long x = a;", "check", /found long/],
        ["public int y = a;", "build", /missing public instance field/],
    ]) {
        supply(field);
        const report = invoke(cwd, action, 1);
        assert.match(report, /point\.ts:6:5 CSHARP_LINK.*Point\.x/);
        assert.match(report, reason);
        assert.equal(existsSync(join(cwd, "out/csharp/manifest.json")), false);
    }
    supply("public Number x = a;");
    invoke(cwd, "build", 0);
    assert.doesNotMatch(moduleSource(cwd), /\.@holds/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("recursive fixed initializers own lists and lend stable constant cells", () => {
    const cwd = temporaryDirectory("nested fixed ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { comptime } from "lang:comptime";

type Row = int32[];
type Rows = Row[1];
type V = Row | null;
const t: Rows = [[1]];
function make(): Rows { return [[2]]; }
function sparse(): V[3] {
    let values = new V[3]();
    values[1] = [7];
    return move(values);
}
function fresh(): Rows { return comptime(make()); }
function first(a: Rows): int32 { return a[0][0]; }
function read(i: uint32): int32 { return t[i][0]; }
export function main(): void {
    let x = fresh();
    x[0].push(3);
    const y = fresh();
    if (x[0].len() !== 2 || first(y) !== 2 || y[0].len() !== 1) throw new Error("fresh");
    if (read(0) !== 1 || first(comptime(make())) !== 2) throw new Error("read");
    const empty = new Row[0]();
    const maybe = new V[1]();
    const changed = comptime(sparse());
    const middle: borrow<V> = changed[1];
    if (changed[0] !== null || middle === null || middle[0] !== 7 || changed[2] !== null) throw new Error("sparse");
    for (const item of empty) throw new Error("unexpected item");
    if (maybe[0] !== null) throw new Error("zero");
}
`,
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("managed projections copy scalar and text loans and distinguish lent and consumed callbacks", () => {
    const cwd = temporaryDirectory("managed projections ");
    invoke(cwd, "new", 0);
    application(cwd);
    const names = ["view", "run", "apply", "first", "read", "set", "drain"];
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({
            targets: { csharp: { exports: { "src/main.ts": names } } },
        }),
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { run as drive } from "common:executor/loop";
export function drain(): void { drive(); }
class View {
    n: borrow<int32, x>;
    constructor(x: int32) { this.n = x; }
}
export function view(x: int32): origins<View, x> { return new View(x); }
interface Sink { take(this: owned<this>): int32; }
export function run(s: owned<Sink>): int32 { return move(s).take(); }
export function apply(f: (x:int32)=>int32): int32 { return f(1); }
export function first(xs: string[]): borrow<string,xs> { return xs[0]; }
export function read(p:{é:int32}):int32 { return p.é; }
export async function set(x: mut<int32>): Task<void> { x = 31; }
`,
    );
    invoke(cwd, "build", 0);
    const manifest = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"), "utf8"));
    const owner = manifest.exports[0].type;
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using System;
class Probe : IDisposable {
    int count;
    public void Dispose() { ++count; }
    int Take() => 9;
    int Add(int x) => x + 4;
    static void Main() {
        using var executor = new ${manifest.exports.find(row => row.name === "set").executor}();
        executor.enter(caller => {
        var p = new Probe();
        int x = 0;
        var ready = ${owner}.set(caller, ref x);
        if (x != 31) throw new Exception("synchronous prefix");
        ${owner}.drain(caller);
        ready.GetAwaiter().GetResult();
        if (${owner}.view(27).n != 27) throw new Exception("scalar");
        if (${owner}.first(["ab", "c"]) != "ab") throw new Exception("text");
        if (${owner}.read(new() { @é = 5 }) != 5) throw new Exception("name");
        if (${owner}.apply(p.Add) != 5 || p.count != 0) throw new Exception("lent");
        if (${owner}.run(p.Take) != 9 || p.count != 1) throw new Exception("owned");
        });
    }
}`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("a function that only receives null for its interface runs", () => {
    const cwd = temporaryDirectory("empty receivers ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Runs, call } from "./boundary";
function f(x: Runs | null): int32 {
    if (x === null) return 0;
    return call(x);
}
export function main(): void { if (f(null) !== 0) throw new Error("called"); }`,
    );
    writeFileSync(
        join(cwd, "src/boundary.ts"),
        `import { attr, native } from "lang:attributes";
export interface Runs { run(): int32; }
import { boundary as ProviderApi } from "./boundary.cs";
attr(native({binds:ProviderApi.call,thread:"any", requires:"nothing", fails:false}),
    {x:native({escapes:"no",calls:["during","repeated"],accepts:"native"})});
export declare function call(x: Runs): int32;`,
    );
    writeFileSync(
        join(cwd, "src/boundary.cs"),
        `public static class boundary {
        public static int call(System.Func<int> f) => f();
    }`,
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("unquotable source paths keep escaped sites outside C# line directives", () => {
    const cwd = temporaryDirectory("odd source ");
    invoke(cwd, "new", 0);
    application(cwd);
    const name = 'src/odd"file.ts';
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: name, targets: ["csharp"] }));
    writeFileSync(
        join(cwd, name),
        `function check(n: int32): int32 { return n + 1; }
export function main():void { if (check(4) !== 5) throw new Error("wrong"); }`,
    );
    invoke(cwd, "build", 0);
    const code = markedSource(cwd);
    assert.match(code, /\/\/ source .*odd\\"file/);
    assert.doesNotMatch(code, /#line .*odd/);
});

test("export refusals name the declaration, offending path and colliding arms", () => {
    const cwd = temporaryDirectory("export diagnostics ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({ targets: { csharp: { exports: { "src/main.ts": ["f"] } } } }),
    );
    for (const [source, message] of [
        [
            "export function f(x:int32[] | int32[2]):int32 { return 1; }",
            /parameter x.*int32\[\].*int32\[2\].*export two functions/,
        ],
        [
            "export function f(): (x:int32)=>int32 { return (n:int32):int32 => n; }",
            /result.*int32.*returned or retained function/,
        ],
        [
            "export function f(p: { cb: (x:int32)=>int32 }):int32 { return p.cb(1); }",
            /parameter p\.cb.*int32.*immediate delegate/,
        ],
    ]) {
        writeFileSync(join(cwd, "src/main.ts"), source);
        const report = invoke(cwd, "check", 1);
        assert.match(report, /main\.ts:1:.*CSHARP_EXPORT/);
        assert.match(report, message);
    }
});

test("a text extension alone supplies the runtime for a prepared suffix", () => {
    const cwd = temporaryDirectory("text extension ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        'export function main():void { let s = "a"; s += "b"; if (s !== "ab") throw new Error("growth"); }',
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.match(code, /Text\.Extend\(ref /);
    assert.doesNotMatch(code, /Text\.(?:Single|Concat|Part)\b/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("stored CLR handles compare references without an identity method", () => {
    const cwd = temporaryDirectory("handle equality ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Allocation } from "common:allocation";
import { unsafe } from "lang:unsafe";

export function main(): void {
    const first = unsafe(() => new Allocation<uint32, uint32>(7, 41));
    const alias = first;
    const other = unsafe(() => new Allocation<uint32, uint32>(8, 41));
    const observed: uint32 = unsafe(() => alias.value());
    const same = first === alias && first !== other;
    const x = unsafe(() => first.take());
    const header: uint32 = unsafe(() => alias.header());
    const a = unsafe(() => alias.release());
    const y = unsafe(() => other.take());
    const b = unsafe(() => other.release());
    if (!same || x !== observed || y !== 41 || a !== 7 || b !== 8 || header !== a) {
        throw new Error("Allocation identity or ownership");
    }
}
`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.match(code, /Object\.ReferenceEquals\(first, alias\)/);
    assert.match(code, /!global::System\.Object\.ReferenceEquals\(first, other\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("narrowed union loans pass the original active arm to a borrowed argument", () => {
    const cwd = temporaryDirectory("narrowed borrowed input ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `
function consume(value: string | int32 | boolean): int32 {
    if (is<int32>(value)) return value;
    if (is<boolean>(value)) return value ? 2 : 3;
    return value === "word" ? 4 : 5;
}
function use(value: owned<string | int32 | boolean | null>): int32 {
    if (value === null) return 1;
    return consume(value);
}
export function main(): void {
    if (use(null) !== 1 || use(true) !== 2 || use(false) !== 3 || use("word") !== 4 || use(17) !== 17)
        throw new Error("lost arm");
}`,
    );
    invoke(cwd, "build", 0);
    const source = moduleSource(cwd);
    assert.match(source, /consume\(.*UnionLoan\.From\(/);
    assert.doesNotMatch(source, /Loan\.Snapshot\(\(\w+ switch/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});
