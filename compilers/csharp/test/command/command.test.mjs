import { installExecutor } from "../support/executor.mjs";
import { application, moduleSource, sdkTargets } from "../support/project.mjs";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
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

test("new, check, build, source finding and refusal preserve the last good output", () => {
    const cwd = temporaryDirectory("csharp command ");
    for (const command of ["help", "new"]) {
        const report = invoke(cwd, command, 0);
        assert.match(report, /dotnet new console/);
        assert.doesNotMatch(report, /AllowUnsafeBlocks/);
        for (const name of ["Trim", "Aot", "SingleFile"]) {
            assert.ok(report.includes(`<Enable${name}Analyzer>false</Enable${name}Analyzer>`));
        }
        assert.match(report, /handbook\/csharp\/build/);
    }
    assert.equal(existsSync(join(cwd, "app.csproj")), false);
    assert.equal(existsSync(join(cwd, "tsconfig.csharp.json")), false);
    installExecutor(cwd);
    assert.deepEqual(JSON.parse(readFileSync(join(cwd, "tsconfig.json"), "utf8")).compilerOptions.paths, {
        "*": ["./node_modules/*/types/index.d.ts", "./node_modules/*/src/index.ts"],
    });
    const source = join(cwd, "src/main.ts");
    writeFileSync(source, "export function main(): void {}");
    assert.match(invoke(cwd, "build", 1), /dotnet new console/);
    writeFileSync(join(cwd, "Example.csproj"), '<Project Sdk="Microsoft.NET.Sdk" />');
    const setup = invoke(cwd, "build", 1);
    for (const line of ["CSHARP_PROJECT", "runtime-async=on", "node_modules", "/handbook/csharp/build/"]) {
        assert.ok(setup.includes(line), setup);
    }
    application(cwd);
    invoke(cwd, "check", 0);
    const file = join(cwd, "out/csharp/manifest.json");
    assert.equal(existsSync(file), false);
    assert.match(invoke(cwd, "build", 0), /dotnet build -c Release/);
    assert.equal(existsSync(join(cwd, "out/csharp/Tsonic.Program.csproj")), false);
    const manifest = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json")));
    assert.ok(manifest.files.every(path => path.endsWith(".cs")));
    const before = moduleSource(cwd);
    assert.match(before, /internal static void MainFunc\(\)/);
    writeFileSync(source, "export function main(): void { missing(); }");
    const report = invoke(cwd, "check", 1);
    assert.match(report, /main\.ts/);
    assert.doesNotMatch(report, /CSHARP_/);
    writeFileSync(source, "export async function main(): Task<void> {}");
    invoke(cwd, "build", 0);
    const asyncSource = moduleSource(cwd);
    assert.notEqual(asyncSource, before);
});

test("assembly imports require restored assets and resolve through one namespace", () => {
    const cwd = temporaryDirectory("csharp metadata ");
    invoke(cwd, "new", 0);
    application(cwd, { restore: false });
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { File, Directory } from "System.IO";
export function main(): void {
    const here = Directory.Exists(".");
    const file = File.Exists("Example.csproj");
}
`,
    );
    assert.match(invoke(cwd, "check", 1), /dotnet restore/);
    execFileSync("dotnet", ["restore", "Example.csproj"], { cwd, timeout: 90000 });
    invoke(cwd, "check", 0);
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.match(code, /global::@System\.@IO\.@Directory\.@Exists\(/);
    assert.match(code, /global::@System\.@IO\.@File\.@Exists\(/);
});

test("test mode restores the acknowledged bound without changing nested checks", () => {
    const cwd = temporaryDirectory("csharp access ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { unsafe } from "lang:unsafe";
function update(a: mut<int32[]>, b: uint32[], i: uint32): int32 {
    unsafe(() => a[b[i]] += 1);
    return unsafe(() => a[i]);
}
export function main(): void {
    let a: int32[] = [1];
    const b: uint32[] = [0];
    while (update(a, b, 0) !== 2) {}
}
`,
    );
    invoke(cwd, "build", 0);
    const guards = () => moduleSource(cwd).match(/Messages\.Bounds|\bb\.At\(/g).length;
    assert.equal(guards(), 1);
    const result = spawnSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build", "--test"], {
        cwd,
        encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.equal(guards(), 3);
});

test("the selected CLR attribute overload and inline request have no runtime call", () => {
    const cwd = temporaryDirectory("csharp attr ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { attr, inline } from "lang:attributes";
import { Description } from "System.ComponentModel";
attr(inline);
attr(Description("double"));
function twice(n: int32): int32 { return n + n; }
export function main(): void { while (twice(1) !== 2) {} }
`,
    );
    invoke(cwd, "build", 0);
    const output = moduleSource(cwd);
    assert.match(output, /MethodImplOptions\.AggressiveInlining/);
    assert.ok(output.includes('DescriptionAttribute("double")'));
    assert.doesNotMatch(output, /\battr\(/);
});

test("deprecation survives parameter and structural erasure without leaking to equal layouts", () => {
    const cwd = temporaryDirectory("csharp deprecated ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { attr, deprecated } from "lang:attributes";
attr(deprecated("old alias"), { value: deprecated("old field") });
type Old = { value: int32 };
type Fresh = { value: int32 };
attr({ input: deprecated("use the new input") });
function read(input: Old): int32 { return input.value; }
export function main(): void {
    const fresh: Fresh = { value: 7 };
    while (read(fresh) !== 7) {}
}
`,
    );
    invoke(cwd, "build", 0);
    const output = moduleSource(cwd);
    for (const message of ["old alias", "old field", "use the new input"]) {
        assert.ok(output.split("\n").some(line => line.includes("// deprecated ") && line.includes(message)));
    }
    assert.doesNotMatch(moduleSource(cwd), /ObsoleteAttribute/);
});

test("a reached local native function needs its source and shares one adapter", () => {
    const cwd = temporaryDirectory("csharp native ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { width } from "./render";
export function main(): void {
    if (width("😀") !== 2 || width("x") !== 1) throw new Error("bad conversion");
}
`,
    );
    writeFileSync(
        join(cwd, "src/render.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({thread:"any", requires:"nothing", fails:false}), {value:native({keeps:false, escapes:"no"})});
export declare function width(value: string): uint32;`,
    );
    assert.match(invoke(cwd, "build", 1), /CSHARP_LINK/);
    writeFileSync(
        join(cwd, "src/render.cs"),
        "public static class render { public static uint width(string value) => (uint)value.Length; }",
    );
    writeFileSync(
        join(cwd, "src/render.ts"),
        `import { attr, native } from "lang:attributes";
import { render as ProviderApi } from "./render.cs";
attr(native({binds:ProviderApi.width,thread:"any", requires:"nothing", fails:false}), {value:native({keeps:false, escapes:"no"})});
export declare function width(value: string): uint32;`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.equal(code.match(/global::@render\.@width\(/g)?.length, 1);
    assert.match(code, /global::@render\.@width\(a0\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("static operations with equal names use the declaring class even without a layout", () => {
    const cwd = temporaryDirectory("declaring class ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Left, Right } from "./answer";
export function main(): void {
    if (Left.read() !== 1 || Right.read() !== 2) throw new Error("wrong class");
}`,
    );
    const read = type => `attr(native({binds:${type},category:"value"}), {
    read:native({thread:"any",requires:"nothing",fails:false})
});`;
    writeFileSync(
        join(cwd, "src/answer.ts"),
        `import { Copy } from "lang:capabilities";
import { attr, native } from "lang:attributes";
import { answer_Left as NativeLeft, answer_Right as NativeRight } from "./answer.cs";
${read("NativeLeft")}
export declare class Left implements Copy { static read(): int32; }
${read("NativeRight")}
export declare class Right implements Copy { static read(): int32; }`,
    );
    writeFileSync(
        join(cwd, "src/answer.cs"),
        `public static class answer {
    public struct Left { public static int read() => 1; }
    public struct Right { public static int read() => 2; }
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    for (const name of ["Left", "Right"]) {
        assert.ok(code.includes("global::@answer.@" + name + ".@read()"));
    }
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("selected library exports have matching managed names and no entry point", () => {
    const cwd = temporaryDirectory("csharp exports ");
    invoke(cwd, "new", 0);
    application(cwd);
    const project = join(cwd, "Example.csproj");
    writeFileSync(project, readFileSync(project, "utf8").replace(">Exe<", ">Library<"));
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({
            targets: { csharp: { exports: { "src/main.ts": ["echo", "seven"] } } },
        }),
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `export function echo(value: string): string { return value; }
export async function seven(): Task<int32> { return 7; }
export function omitted(): boolean { return false; }
`,
    );
    invoke(cwd, "build", 0);
    const manifest = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json")));
    assert.ok(manifest.start === null && !manifest.files.includes("generated/Start.cs"));
    assert.deepEqual(
        manifest.exports.map(row => row.name),
        ["echo", "seven"],
    );
    assert.equal(manifest.exports[1].waits, true);
    const source = readFileSync(join(cwd, "out/csharp/generated/Exports.cs"), "utf8");
    assert.ok(!Object.hasOwn(manifest, "host"));
    assert.deepEqual(
        manifest.exports.map(row => row.executor),
        [null, "global::@Tsonic.@Platform.@Executor"],
    );
    assert.ok(source.includes("namespace " + manifest.exports[0].type.split(".").slice(0, -1).join(".") + " {"));
    const body = name => {
        const target = source.split("@" + name + "(")[1].match(/ExportCalls\.(Encoded_Call\d+)\(/)[1];
        return source.split(" " + target + "(")[1].split("    }")[0];
    };
    assert.doesNotMatch(body("Echo"), /Loop\.Current/);
    assert.doesNotMatch(body("Seven"), /Loop\.Current/);
    for (const row of manifest.exports) {
        assert.ok(source.includes("public static class @" + row.type.split(".").at(-1).replace(/^@/, "")));
        assert.ok(source.includes("@" + row.method + "("));
    }
    execFileSync("dotnet", ["build", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("a native provider is linked by the restored project path and reports stable content ids", () => {
    const cwd = temporaryDirectory("csharp provider ");
    invoke(cwd, "new", 0);
    application(cwd, { restore: false });
    const lib = join(cwd, "node_modules/provider");
    mkdirSync(join(lib, "src"), { recursive: true });
    writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ dependencies: { "@tsonic/common": "*", provider: "1.0.0" } }),
    );
    writeFileSync(join(lib, "package.json"), JSON.stringify({ name: "provider", version: "1.0.0" }));
    writeFileSync(join(lib, "tsonic.json"), JSON.stringify({ name: "sample:", targets: ["csharp"] }));
    writeFileSync(
        join(lib, "provider.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk">
        <PropertyGroup><TargetFramework>net11.0</TargetFramework></PropertyGroup></Project>`,
    );
    writeFileSync(
        join(lib, "src/probe.ts"),
        `import { attr, native } from "lang:attributes";
import { probe as ProviderApi } from "./probe.cs";
attr(native({binds:ProviderApi.answer,thread:"any",requires:"nothing",fails:false}));
export declare function answer(): int32;`,
    );
    writeFileSync(join(lib, "src/probe.cs"), "public static class probe { public static int answer() => 42; }");
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { answer } from "sample:probe";
export function main(): void { if (answer() !== 42) throw new Error("provider"); }`,
    );
    const restore = () => execFileSync("dotnet", ["restore", "Example.csproj"], { cwd, timeout: 90000 });
    restore();
    for (const action of ["check", "build"]) {
        assert.match(invoke(cwd, action, 1), /CSHARP_PROJECT.*dotnet add reference.*provider\.csproj.*dotnet restore/);
    }
    const project = join(cwd, "Example.csproj");
    writeFileSync(
        project,
        readFileSync(project, "utf8").replace(
            "</ItemGroup>",
            '<ProjectReference Include="node_modules/provider/provider.csproj" /></ItemGroup>',
        ),
    );
    restore();
    invoke(cwd, "build", 0);
    assert.match(moduleSource(cwd), /global::@probe\.@answer\(\)/);
    const supplier = join(lib, "src/probe.cs");
    writeFileSync(supplier, "namespace provider;\n" + readFileSync(supplier, "utf8"));
    invoke(cwd, "build", 0);
    const manifest = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json")));
    assert.ok(manifest.packages.some(row => row.id === "provider@1.0.0/src/probe.cs" && row.digest.length === 64));
    assert.ok(!JSON.stringify(manifest.packages).includes(cwd));
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("a provider function and a local function can share a dispatch table", () => {
    const cwd = temporaryDirectory("csharp function value ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { width } from "./render";
function second(value: string): uint32 { return 9; }
function through(fn: (value: string) => uint32): uint32 { return fn("abc"); }
export function main(): void {
    const f = width;
    if (f("ab") !== 2 || through(width) !== 3 || through(second) !== 9) throw new Error("dispatch");
}
`,
    );
    writeFileSync(
        join(cwd, "src/render.ts"),
        `import { attr, native } from "lang:attributes";
import { render as ProviderApi } from "./render.cs";
attr(native({binds:ProviderApi.width,thread:"any", requires:"nothing", fails:false}), {value:native({keeps:false, escapes:"no"})});
export declare function width(value: string): uint32;`,
    );
    writeFileSync(
        join(cwd, "src/render.cs"),
        "public static class render { public static uint width(string value) => (uint)value.Length; }",
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("cname emits a separate unmanaged stub for a nonfailing library function", () => {
    const cwd = temporaryDirectory("csharp symbol ");
    invoke(cwd, "new", 0);
    application(cwd);
    const project = join(cwd, "Example.csproj");
    writeFileSync(project, readFileSync(project, "utf8").replace(">Exe<", ">Library<"));
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({
            targets: { csharp: { exports: { "src/main.ts": ["twice"] } } },
        }),
    );
    const file = join(cwd, "src/main.ts");
    writeFileSync(
        file,
        'import { attr, cname } from "lang:attributes";\nattr(cname("twice_i32")); export function twice(n: int32): int32 { return n + n; }',
    );
    invoke(cwd, "build", 0);
    const managed = moduleSource(cwd, { entry: "twice_i32", owner: "global::Unnamed.Inner.Main", method: "Twice" });
    assert.doesNotMatch(managed, /UnmanagedCallersOnly/);
    const symbol = join(cwd, "out/csharp/generated/NativeSymbols.cs");
    const module = readFileSync(symbol, "utf8");
    assert.match(module, /UnmanagedCallersOnly\(EntryPoint = "twice_i32"/);
    assert.match(module, /CallConvCdecl/);
    assert.match(module, /public static int Symbol\d+\(int (n)\) => global::Unnamed\.Inner\.Main\.Twice\(\1\);/);
    writeFileSync(
        file,
        'import { attr, cname } from "lang:attributes";\nattr(cname("invert")); export function twice(n: boolean): boolean { return !n; }',
    );
    invoke(cwd, "build", 0);
    assert.doesNotMatch(
        moduleSource(cwd, { entry: "invert", owner: "global::Unnamed.Inner.Main", method: "Twice" }),
        /UnmanagedCallersOnly/,
    );
    assert.match(
        readFileSync(symbol, "utf8"),
        /public static byte Symbol\d+\(byte (n)\) => global::Unnamed\.Inner\.Main\.Twice\(\1 != 0\) \? \(byte\)1 : \(byte\)0;/,
    );
    writeFileSync(
        file,
        'import { attr, cname } from "lang:attributes";\nattr(cname("twice_text")); export function twice(n: string): string { return n + n; }',
    );
    assert.match(invoke(cwd, "build", 1), /CSHARP_ATTRIBUTE.*cname.*scalar bridge/);
});

test("closed assembly methods retain receiver and method substitutions", () => {
    const cwd = temporaryDirectory("csharp closed ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Array } from "System";
import { StringBuilder } from "System.Text";
export function main(): void {
    const builder = new StringBuilder();
    builder.Append("test");
    const empty = Array.Empty<int32>();
}
`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.match(code, /global::@System\.@Array\.@Empty<int>\(\)/);
    assert.match(code, /\.@Append\(/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("assembly adapters close declaring type arguments and change typed receivers in place", () => {
    const cwd = temporaryDirectory("csharp receiver ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { List } from "System.Collections.Generic";
import { SpinWait } from "System.Threading";
export function main(): void {
    const values = new List<int32>();
    values.Add(42);
    if (values.Count() !== 1) throw new Error("constructed receiver");
    let state = new SpinWait();
    let previous = state;
    state.SpinOnce();
    if (previous.Count() !== 0 || state.Count() !== 1) throw new Error("value writeback");
}
`,
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

function arithmetic(source, status = 0) {
    const cwd = temporaryDirectory("csharp arithmetic ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(join(cwd, "src/main.ts"), source);
    const report = invoke(cwd, "build", status);
    if (status !== 0) {
        return report;
    }
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
    return moduleSource(cwd);
}

test("direct tuple precedes a hidden out projection", () => {
    const code = arithmetic(`import { Math } from "System";
export function main(): void {
    const n: int32 = 17;
    const d: int32 = 5;
    const pair = Math.DivRem(n, d);
    if (pair.first !== 3 || pair.second !== 2) throw new Error("quotient and remainder");
}`);
    assert.match(code, /@DivRem\([^;]+\)/);
    assert.doesNotMatch(code, /out int out0/);
});

test("two direct overloads that collapse to one signature remain unavailable", () => {
    const message = arithmetic(
        `import { Math } from "System";
export function main(): void {
    const n: int64 = 17;
    const d: int64 = 5;
    const pair = Math.DivRem(n, d);
}`,
        1,
    );
    assert.match(message, /LINK10/);
});

test("a hidden CLR out slot and the method result become one named record", () => {
    const code = arithmetic(`import { Int32 } from "System";
export function main(): void {
    const pair = Int32.TryParse("17");
    if (!pair.returned || pair.result !== 17) throw new Error("parsed value");
}`);
    assert.match(code, /@TryParse\([^;]+out int out0\)/);
});

test("managed entry points preserve nullable results and borrowed task arguments", () => {
    const cwd = temporaryDirectory("csharp library values ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({
            targets: { csharp: { exports: { "src/main.ts": ["lookup", "later", "items", "drain", "firstKey"] } } },
        }),
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { run } from "common:executor/loop";
export function drain(): void { run(); }
export function lookup(value: string | null): string | null {
    return value;
}
export async function later(value: string): Task<string> { return value; }
export function items(): int32[] { return [1, 2]; }
export function firstKey(value: uint32 | null): borrow<uint32 | null, value> { return value; }
`,
    );
    invoke(cwd, "build", 0);
    const { exports } = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json")));
    const owner = exports[0].type;
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using System;
class Probe {
    static void Main() {
        using var owner = new ${exports[1].executor}();
        owner.enter(caller => {
            var pending = Check(caller);
            ${owner}.Drain(caller);
            pending.GetAwaiter().GetResult();
        });
    }
    static async System.Threading.Tasks.Task Check(${exports[1].executor} caller) {
        if (${owner}.FirstKey(null) != null || ${owner}.FirstKey(0) != 0) throw new Exception("key");
        if (${owner}.Lookup(null) != null || ${owner}.Lookup("a") != "a") throw new Exception();
        if (await ${owner}.Later(caller, "😀") != "😀" || ${owner}.Items()[1] != 2) throw new Exception();
    }
}
`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("field-only metadata on a large value uses its native field cell", () => {
    const cwd = temporaryDirectory("csharp native field ");
    invoke(cwd, "new", 0);
    application(cwd);
    const names = Array.from({ length: 257 }, (_, i) => "n" + i);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { attr } from "lang:attributes";
import { NonSerialized } from "System";
attr({ n256: NonSerialized() });
class Big {
    ${names.map(name => name + ": int32;").join("\n")}
    constructor() { ${names.map(name => "this." + name + " = 0;").join("\n")} }
}
export function main(): void {
    let value = new Big();
    value.n256 = 42;
    if (value.n256 !== 42) throw new Error("field");
}`,
    );
    invoke(cwd, "build", 0);
    const text = moduleSource(cwd);
    assert.match(
        text,
        /private sealed class Storage\s*\{[^}]*\[global::@System\.@NonSerializedAttribute\(\)\] internal int _n256;/,
    );
    assert.match(text, /internal readonly ref int _n256 => ref data\._n256;/);
});

test("managed alignment requires a CLR guarantee at the marker", () => {
    const cwd = temporaryDirectory("csharp alignment ");
    invoke(cwd, "new", 0);
    application(cwd);
    const file = join(cwd, "src/main.ts");
    writeFileSync(
        file,
        `import { attr, align } from "lang:attributes";
attr(align(8));
class Small { n: int32; constructor(n: int32) { this.n = n; } }
export function main(): void { const small = new Small(7); if (small.n !== 7) throw new Error("alignment"); }`,
    );
    invoke(cwd, "build", 0);
    const types = moduleSource(cwd);
    assert.match(types, /private ulong alignment;/);
    writeFileSync(
        file,
        `import { Clone } from "lang:capabilities";
import { attr, align } from "lang:attributes";
attr(align(64));
class Row implements Clone { n: int32; constructor(n: int32) { this.n = n; } }
export function main(): void { const row = new Row(7); }`,
    );
    assert.match(invoke(cwd, "build", 1), /CSHARP_ATTRIBUTE.*cannot guarantee 64-byte alignment/);
});

test("requests without a distinct CLR destination fail at the marker", () => {
    const cwd = temporaryDirectory("csharp marker destination ");
    invoke(cwd, "new", 0);
    application(cwd);
    const file = join(cwd, "src/main.ts");
    for (const [marker, body] of [
        [
            "Description",
            'attr({ n: Description("x") }); type A = { n: int32 }; export function main(): void { const a: A = { n: 1 }; }',
        ],
        [
            "Description",
            'attr(Description("alias")); type A = { n: int32 }; export function main(): void { const a: A = { n: 1 }; }',
        ],
        [
            "Description",
            'attr({ constructor: Description("ctor") }); class A { constructor() {} } export function main(): void { const a = new A(); }',
        ],
        [
            "DefaultProperty",
            'attr(DefaultProperty("n")); class A { n: int32; constructor() { this.n = 1; } } export function main(): void { const a = new A(); }',
        ],
    ]) {
        writeFileSync(
            file,
            `import { attr } from "lang:attributes";\nimport { ${marker} } from "System.ComponentModel";\n${body}`,
        );
        assert.match(invoke(cwd, "build", 1), /CSHARP_ATTRIBUTE/);
    }
});

test("mutable exports write through on failure and check Index before calling", () => {
    const cwd = temporaryDirectory("csharp ref ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({
            targets: { csharp: { exports: { "src/main.ts": ["checked", "change"] } } },
        }),
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Index } from "common:index";
export function checked(i: uint32): Index<3> { return Index.from<3>(i); }
export function change(n: mut<int32>, s: mut<string>, i: Index<3>): void {
        n = 9;
        s = "changed";
        throw new Error("failed");
    }`,
    );
    invoke(cwd, "build", 0);
    const owner = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"))).exports[0].type;
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using System;
class Probe {
    static void Main() {
        int n = 0;
        string s = "start";
        try { using var invalid = ${owner}.Checked(3); throw new Exception("accepted invalid index"); }
        catch (Exception e) when (e.Message == "The index is out of range") {}
        try { ${owner}.Change(ref n, ref s, null!); throw new Exception("accepted a null index"); }
        catch (ArgumentNullException) {}
        if (n != 0 || s != "start") throw new Exception();
        using var valid = ${owner}.Checked(2);
        try { ${owner}.Change(ref n, ref s, valid); throw new Exception(); }
        catch (Exception e) when (e.Message == "failed") {}
        if (n != 9 || s != "changed") throw new Exception();
    }
}`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("managed records preserve nested lists and text after storage ends", () => {
    const cwd = temporaryDirectory("csharp records ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({
            targets: { csharp: { exports: { "src/main.ts": ["pass"] } } },
        }),
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `type Row = { label: string; cells: int32[][] };
export function pass(row: owned<Row>): Row { return move(row); }`,
    );
    invoke(cwd, "build", 0);
    const owner = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"))).exports[0].type;
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using System;
class Probe {
    static void Main() {
        int[][] data = [[1, 2], [], [3]];
        var copy = ${owner}.Pass(new() { Label = "row", Cells = data });
        data[0][1] = 9;
        if (copy.Label != "row" || copy.Cells[0][1] != 2 || copy.Cells[1].Length != 0 || copy.Cells[2][0] != 3)
            throw new Exception();
    }
}`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("managed fixed records validate length and import elements by position", () => {
    const cwd = temporaryDirectory("fixed records ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({
            targets: { csharp: { exports: { "src/main.ts": ["pass", "empty"] } } },
        }),
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `type Row = { label: string; n: int32 };
export function pass(rows: owned<Row[2]>): Row[2] { return move(rows); }
export function empty(values: owned<string[0]>): string[0] { return move(values); }`,
    );
    invoke(cwd, "build", 0);
    const owner = JSON.parse(readFileSync(join(cwd, "out/csharp/manifest.json"))).exports[0].type;
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using System;
class Probe {
    static void Main() {
        var got = ${owner}.Pass([new(){Label="first",N=8},new(){Label="second",N=2}]);
        if (got.Length != 2 || got[0].Label != "first" || got[1].N != 2) throw new Exception();
        if (${owner}.Empty([]).Length != 0) throw new Exception();
        try { ${owner}.Pass([]); } catch (ArgumentException) { return; }
        throw new Exception("missing length check");
    }
}`,
    );
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("source modules keep stable paths and call order without line directives", () => {
    const cwd = temporaryDirectory("csharp modules ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({ main: "src/main.ts", targets: { csharp: { styleNames: false } } }),
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        'import { first } from "./worker";\nexport function main(): void { first(); }',
    );
    const source = join(cwd, "src/worker.ts");
    const program =
        "export function first(): void {\n    second(); third();\n    second();\n}\nfunction second(): void {}\nfunction third(): void {}";
    writeFileSync(source, program);
    const output = join(cwd, "out/csharp");
    function build() {
        invoke(cwd, "build", 0);
        const paths = JSON.parse(readFileSync(join(output, "manifest.json"))).files;
        return paths
            .filter(p => /^generated\/.+\/(?:main|worker)\.cs$/.test(p))
            .map(p => [p, readFileSync(join(output, p), "utf8")]);
    }
    const before = build();
    assert.equal(before.length, 2);
    const main = before.find(([path]) => path.endsWith("/main.cs"));
    const worker = before.find(([path]) => path.endsWith("/worker.cs"));
    assert.match(main[0], /\/main\.cs$/);
    assert.match(worker[0], /\/worker\.cs$/);
    assert.match(main[1], /internal static class main\b/);
    assert.match(worker[1], /internal static class worker\b/);
    assert.match(main[1], /static void mainFunc\(\)/);
    assert.match(main[1], /using static Tsonic\.Generated\.worker;/);
    assert.match(main[1], /\sfirst\(\);/);
    for (const [, code] of before) {
        assert.doesNotMatch(code, /^\s*#line\b/m);
    }
    const calls = [...worker[1].matchAll(/^\s*(?:worker\.)?(second|third)\(\);/gm)];
    assert.deepEqual(
        calls.map(call => call[1]),
        ["second", "third", "second"],
    );
    writeFileSync(source, "\n" + program);
    const after = new Map(build());
    assert.equal(after.get(main[0]), main[1]);
    assert.equal(after.get(worker[0]), worker[1]);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("source folders, same-stem modules, type homes and counted loops survive C# emission", () => {
    const cwd = temporaryDirectory("csharp source layout ");
    invoke(cwd, "new", 0);
    application(cwd);
    const src = join(cwd, "src");
    for (const folder of ["left", "right", "model"]) {
        mkdirSync(join(src, folder), { recursive: true });
    }
    writeFileSync(join(src, "file.ts"), "export function one(): int32 { return 1; }");
    writeFileSync(join(src, "required.ts"), "export function two(): int32 { return 2; }");
    writeFileSync(join(src, "record.ts"), "export function record(): int32 { return 3; }");
    writeFileSync(
        join(src, "reader.ts"),
        `import { two } from "./required";
export function required(): int32 { return two(); }`,
    );
    writeFileSync(join(src, "model/result.ts"), "export type Result = { amount: int32; };");
    writeFileSync(
        join(src, "left/work.ts"),
        `import { Result as workerResult } from "../model/result";
export function total(count: int32): workerResult {
    let sum: int32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        sum += i;
    }
    const answer: workerResult = { amount: sum };
    return answer;
}`,
    );
    writeFileSync(
        join(src, "right/work.ts"),
        `export function extra(executor: int32): int32 {
    const small: uint8 = 8;
    return executor + int32(small);
}
export function calculate(start: int32, factor: int64, by: int64): int64 {
    const baseValue: int64 = int64(start);
    return factor > 0 ? baseValue + factor * by : baseValue - (factor - by);
}`,
    );
    writeFileSync(
        join(src, "main.ts"),
        `import { total } from "./left/work";
import { extra, calculate } from "./right/work";
import { one } from "./file";
import { required } from "./reader";
import { record } from "./record";
function addOne(file: int32): int32 { return file + one(); }
function plain(): int32 { return one(); }
export function main(): void {
    if (plain() + required() !== 3 || addOne(record()) !== 4) throw new Error("keyword");
    const result = total(4);
    if (extra(result.amount) !== 14) throw new Error("wrong sum");
    if (calculate(4, 3, 2) !== 10 || calculate(4, -3, 2) !== 9) throw new Error("grouping");
}`,
    );
    invoke(cwd, "build", 0);
    const out = join(cwd, "out/csharp");
    const { files } = JSON.parse(readFileSync(join(out, "manifest.json"), "utf8"));
    const read = suffix => {
        const names = files.filter(name => name.startsWith("generated/") && name.endsWith("/" + suffix + ".cs"));
        assert.equal(names.length, 1, suffix + " in " + files.join(", "));
        return readFileSync(join(out, names[0]), "utf8");
    };
    assert.match(read("File"), /static class File\b/);
    assert.match(read("Required"), /static class Required\b/);
    assert.match(read("Record"), /static class Record\b/);
    assert.match(read("Reader"), /using static Tsonic\.Generated\.Required;/);
    assert.match(read("Main"), /using static Tsonic\.Generated\.File;/);
    assert.match(read("Main"), /\sOne\(/);
    assert.match(read("Record"), /int RecordFunc\(/);
    const left = read("Left/Work");
    const right = read("Right/Work");
    assert.match(read("Model/Result"), /struct Result\b[\s\S]*\bint _amount\b/);
    assert.doesNotMatch(left, /struct Result\b|\bcount_2\b/);
    assert.match(left, /using WorkerResult = Model\.Result;/);
    assert.match(left, /\bWorkerResult Total\(int count\)/);
    assert.match(left, /for \(int i = 0; i < count; i\+\+\)/);
    assert.match(left, /sum \+= i;/);
    assert.match(right, /\bExtra\(int executor\)/);
    assert.match(right, /byte small = 8;/);
    assert.match(right, /long baseValue = start;/);
    assert.match(right, /baseValue \+ factor \* by/);
    assert.match(right, /baseValue - \(factor - by\)/);
    assert.match(left, /namespace Left;[\s\S]*static class Work\b/);
    assert.match(right, /namespace Right;[\s\S]*static class Work\b/);
    assert.match(read("Main"), /using static Left\.Work;/);
    assert.match(read("Main"), /using static Right\.Work;/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("C# keeps source comments at their declaration, closing brace and return without moving cleanup", () => {
    const cwd = temporaryDirectory("csharp comments ");
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { drop } from "lang:classes";
import { Cell } from "common:cell";
import { Rc } from "common:rc";
// The cleanup must run on either exit.
class Guard {
    log: Rc<Cell<int32>>;
    constructor(log: Rc<Cell<int32>>) { this.log = log.clone(); }
    @drop close(this: mut<Guard>): void {
        this.log.value.set(1);
    }
}
/** Run one case. */
function leave(early: boolean, log: Rc<Cell<int32>>): void {
    const guard = new Guard(log);
    if (early) {
        return; // early exit
    } /* after branch
         #error ordinary comment */
    return; // final exit
}
export function main(): void {
    const log = new Rc<Cell<int32>>(new Cell<int32>(0));
    leave(true, log);

    if (log.value.get() !== 1) throw new Error("early cleanup");

    // before reset
    log.value.set(0);
    leave(false, log);
    if (log.value.get() !== 1) throw new Error("final cleanup");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.equal([...code.matchAll(/\bstruct Guard\b/g)].length, 1);
    assert.doesNotMatch(code, /partial struct Guard\b/);
    assert.match(code, /\/\/ The cleanup must run on either exit\.\s+internal struct Guard\b/);
    assert.match(code, /\/\/\/ Run one case\.\s+internal static void Leave\b/);
    assert.match(code, /Leave\(true, [^;]+;\n\n +if/);
    assert.match(code, /\n\n +\/\/ before reset\n +\S/);
    assert.match(code, /return; \/\/ early exit/);
    assert.match(code, /\} \/\/ after branch\s+\/\/\s+#error ordinary comment/);
    assert.match(code, /return; \/\/ final exit/);
    assert.doesNotMatch(code, /^\s*#error|\bData\.S\d+/m);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("a text extension joins its prepared suffix without a runtime builder", () => {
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
    assert.match(code, /string\.Concat\(/);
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
    assert.match(source, /return Consume\(UnionLoan\.From\(valueCell\)\);/);
    assert.doesNotMatch(source, /Loan\.Snapshot\(\(\w+ switch/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});
