import { application, moduleSource } from "../support/project.mjs";
import assert from "node:assert/strict";
import { cpSync, symlinkSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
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

test("adjacent text installation keeps the suffix claim without extra owner slots", () => {
    const cwd = mkdtempSync(join(tmpdir(), "text installation "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `class Output {
    text: string;
    constructor() { this.text = ""; }
    put(this: mut<Output>, value: string): void { this.text += value; }
}
function twice(value: string): string {
    let s = "";
    for (let i: int32 = 0; i < 2; i += 1) s += value;
    return s;
}
export function main(): void {
    let output = new Output();
    output.put(twice("é"));
    const old = output.text;
    output.put(old);
    if (old !== "éé" || output.text !== "éééé") throw new Error("changed suffix");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.equal(code.match(/Text\.Extend\(ref v\d+, v\d+\.Copy\(\)\);/g)?.length, 2);
    assert.doesNotMatch(code, /Text\.Extend\(ref v\d+, v\d+\.Take\(\)\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release"], { cwd, timeout: 90000 });
});

test("a type-only import selects the provider value even with no visible fields", () => {
    const cwd = mkdtempSync(join(tmpdir(), "native opaque "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import type { Stamp } from "./stamp";
function absent(): Stamp | null { return null; }
export function main(): void {
    const a: Stamp | null = absent();
    const entries: Stamp[] = [];
    if (entries.len() !== 0 || a !== null) throw new Error("unexpected value");
}`,
    );
    writeFileSync(
        join(cwd, "src/stamp.ts"),
        `import { Copy } from "lang:capabilities";
import { attr, native } from "lang:attributes";
attr(native({category:"value"}));
export declare class Stamp implements Copy {}`,
    );
    const supplier = body => writeFileSync(join(cwd, "src/stamp.cs"), `public static class stamp { ${body} }`);
    supplier("public readonly struct Stamp(long bits) { public long Read() => bits; }");
    invoke(cwd, "build", 0);
    const types = readFileSync(join(cwd, "out/csharp/generated/Types0.cs"), "utf8");
    assert.match(types, /global::stamp\.Stamp/);
    supplier("public struct Stamp { public string Name; }");
    assert.match(invoke(cwd, "check", 1), /stamp\.ts:3:.*CSHARP_LINK.*unmanaged struct/);
});

test("a provider scalar read keeps its verified origin through forwarding", () => {
    const cwd = mkdtempSync(join(tmpdir(), "native scalar "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/Loan.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({thread:"any",requires:"nothing",fails:false}));
export declare function id(x: int32): borrow<int32, x>;`,
    );
    writeFileSync(join(cwd, "src/Loan.cs"), "public static class Loan { public static int id(int x) => x; }");
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { id } from "./Loan";
function forward(x: int32): borrow<int32, x> { return id(x); }
export function main(): void {
    const x: int32 = 42;
    if (forward(x) !== x) throw new Error("wrong read");
}`,
    );
    invoke(cwd, "build", 0);
    const adapter = moduleSource(cwd);
    const report = execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release"], {
        cwd,
        timeout: 90000,
        encoding: "utf8",
    });
    assert.doesNotMatch(report, /warning [A-Z]+[0-9]+/);
    assert.match(adapter, /static int N[0-9]+\(/);
    assert.doesNotMatch(adapter, /Address\.Of\(in .*\.id\(/);
});

test("a mismatched native result points at the first call and keeps the last output", () => {
    const cwd = mkdtempSync(join(tmpdir(), "csharp result mismatch "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        'import { answer } from "./probe";\n' +
            'export function main(): void { if (answer() !== 42) throw new Error("result"); }',
    );
    writeFileSync(
        join(cwd, "src/probe.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({thread:"any",requires:"nothing",fails:false}));
export declare function answer(): int32;`,
    );
    const put = result =>
        writeFileSync(
            join(cwd, "src/probe.cs"),
            `public static class probe { public static ${result} answer() => 42; }`,
        );
    put("int");
    invoke(cwd, "build", 0);
    const path = join(cwd, "out/csharp/manifest.json");
    const before = readFileSync(path, "utf8");
    put("long");
    for (const action of ["check", "build"]) {
        const report = invoke(cwd, action, 1);
        assert.match(report, /src\/main\.ts:2:36 CSHARP_LINK/);
        assert.match(report, /answer/);
        assert.match(report, /\b(?:int|int32|Int32)\b/);
        assert.match(report, /\b(?:long|int64|Int64)\b/);
        assert.equal(readFileSync(path, "utf8"), before);
    }
});

test("link input positions and results must match one overload", () => {
    const cwd = mkdtempSync(join(tmpdir(), "native input "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { add } from "./probe";
export function main(): void { if (add(2, 3) !== 5) throw new Error("sum"); }`,
    );
    writeFileSync(
        join(cwd, "src/probe.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({thread:"any",requires:"nothing",fails:false}));
export declare function add(a: int32, b: int32): int32;`,
    );
    writeFileSync(
        join(cwd, "src/probe.cs"),
        `public static class probe {
        public static int add(int a, long b) => a + (int)b;
        public static long add(byte a, int b) => a + b;
    }`,
    );
    const report = invoke(cwd, "check", 1);
    assert.match(report, /src\/main\.ts:2:36 CSHARP_LINK.*add.*input 2.*expected int.*found long/);
});

test("ordinary builds work with AllowUnsafeBlocks disabled, absent, or enabled by the caller", () => {
    const root = mkdtempSync(join(tmpdir(), "csharp evaluated parent "));
    const cwd = join(root, "app");
    mkdirSync(cwd);
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(join(cwd, "src/main.ts"), "export function main(): void {}");
    const project = join(cwd, "Example.csproj");
    const body = readFileSync(project, "utf8");
    assert.doesNotMatch(body, /AllowUnsafeBlocks/);
    invoke(cwd, "check", 0);
    invoke(cwd, "build", 0);
    for (const value of ["True", "false"]) {
        writeFileSync(
            join(root, "Directory.Build.props"),
            `<Project><PropertyGroup><AllowUnsafeBlocks>${value}</AllowUnsafeBlocks></PropertyGroup></Project>`,
        );
        invoke(cwd, "build", 0);
    }
    writeFileSync(
        project,
        body.replace("</PropertyGroup>", "<AllowUnsafeBlocks>False</AllowUnsafeBlocks></PropertyGroup>"),
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["build", "Example.csproj", "--disable-build-servers"], { cwd });
    const dep = join(cwd, "node_modules", "x");
    mkdirSync(dep, { recursive: true });
    writeFileSync(join(dep, "Extra.cs"), "class Extra {}");
    const exclude = '<Compile Remove="node_modules/**/*.cs" />';
    writeFileSync(project, body.replace(exclude, "<!-- node_modules/ -->"));
    assert.match(invoke(cwd, "check", 1), /CSHARP_PROJECT.*Extra\.cs/);
    writeFileSync(project, body.replace(exclude, '<Compile Remove="./node_modules/**/*.cs"/>'));
    invoke(cwd, "check", 0);
});

// C# LLD 07, provider identity. Whitespace and comments are trivia.
test("the installed provider requires its actual file-scoped namespace", () => {
    const cwd = mkdtempSync(join(tmpdir(), "csharp namespace "));
    invoke(cwd, "new", 0);
    application(cwd);
    const lib = join(cwd, "node_modules/provider");
    mkdirSync(join(lib, "src"), { recursive: true });
    const put = (name, value) => writeFileSync(join(lib, name), JSON.stringify(value));
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ dependencies: { provider: "1.0.0" } }));
    put("package.json", { name: "provider", version: "1.0.0" });
    put("tsonic.json", { name: "sample:", targets: ["csharp"] });
    writeFileSync(
        join(lib, "provider.csproj"),
        '<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>' +
            "<TargetFramework>net11.0</TargetFramework></PropertyGroup></Project>",
    );
    writeFileSync(
        join(lib, "src/probe.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({thread:"any",requires:"nothing",fails:false}));
export declare function answer(): int32;`,
    );
    const project = join(cwd, "Example.csproj");
    writeFileSync(
        project,
        readFileSync(project, "utf8").replace(
            "</ItemGroup>",
            '<ProjectReference Include="node_modules/provider/provider.csproj" /></ItemGroup>',
        ),
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        'import { answer } from "sample:probe";\n' +
            'export function main(): void { if (answer() !== 42) throw new Error("provider"); }',
    );
    const write = prefix =>
        writeFileSync(
            join(lib, "src/probe.cs"),
            prefix + "\npublic static class probe { public static int answer() => 42; }\n",
        );
    write("  namespace provider;");
    execFileSync("dotnet", ["restore", "Example.csproj"], { cwd });
    invoke(cwd, "build", 0);
    write("// provider documentation\n/* license */ namespace /* section */ provider ;");
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--no-restore"], { cwd, timeout: 30000 });
    const alias = join(mkdtempSync(join(tmpdir(), "linked parent ")), "app");
    symlinkSync(cwd, alias, "dir");
    const generated = path => readFileSync(join(cwd, "out/csharp", path), "utf8");
    const first = generated("manifest.json");
    const sources = JSON.parse(first).files.filter(path => path.startsWith("generated/"));
    const text = sources.map(generated);
    invoke(alias, "build", 0);
    assert.equal(generated("manifest.json"), first);
    assert.deepEqual(sources.map(generated), text);
    write("/*\nnamespace provider;\n*/\nnamespace other;");
    const problem = invoke(cwd, "build", 1);
    assert.match(problem, /CSHARP_LINK/);
    assert.match(problem, /namespace/i);
    assert.match(problem, /provider/);
});

test("eight CLR tuple members explain the nested tail and named record alternative", () => {
    const cwd = mkdtempSync(join(tmpdir(), "tuple signature "));
    invoke(cwd, "new", 0);
    application(cwd);
    const lib = join(cwd, "node_modules", "eight");
    mkdirSync(lib, { recursive: true });
    writeFileSync(
        join(lib, "Eight.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk">
<PropertyGroup><TargetFramework>net11.0</TargetFramework><PackageId>Eight.Probe</PackageId>
<Version>1.0.0</Version></PropertyGroup></Project>`,
    );
    writeFileSync(
        join(lib, "Api.cs"),
        `namespace TupleProbe;
public static class Values {
    public static (int,int,int,int,int,int,int,int) Read() => (1,2,3,4,5,6,7,8);
}`,
    );
    const project = join(cwd, "Example.csproj");
    writeFileSync(
        project,
        readFileSync(project, "utf8").replace(
            "</ItemGroup>",
            '<PackageReference Include="Eight.Probe" Version="1.0.0" /></ItemGroup>',
        ),
    );
    const tools = {
        cwd,
        timeout: 60000,
        encoding: "utf8",
        env: { ...process.env, NUGET_PACKAGES: join(cwd, "cache") },
    };
    execFileSync("dotnet", ["pack", join(lib, "Eight.csproj"), "-o", lib, "--source", lib], tools);
    execFileSync("dotnet", ["restore", project, "--source", lib], tools);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Values } from "TupleProbe";
export function main():void { const x=Values.Read(); }`,
    );
    assert.match(invoke(cwd, "check", 1), /LINK10.*nested tail.*named record/);
});

test("read text slices bind only to a read-only span of strings", () => {
    const cwd = mkdtempSync(join(tmpdir(), "text slice "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { first } from "./words";
export function main(): void {
    const data: string[] = ["zero", "one"];
    if (first(data.slice(1)) !== "one") throw new Error("slice");
}`,
    );
    writeFileSync(
        join(cwd, "src/words.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({thread:"program",requires:"nothing",fails:true,reenters:false}), {values:native({escapes:"no"})});
export declare function first(values: Slice<string>): string;`,
    );
    const path = join(cwd, "src/words.cs");
    const source =
        "public static class words { public static string first(System.ReadOnlySpan<string> values) => values[0]; }";
    writeFileSync(path, source);
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj"], { cwd, timeout: 60000 });
    writeFileSync(path, source.replace("System.ReadOnlySpan<string>", "string[]"));
    assert.match(invoke(cwd, "build", 1), /CSHARP_LINK.*expected System.ReadOnlySpan<string>.*found string\[\]/);
});

test("a split supplier returns an array of the declared platform owner", () => {
    const cwd = mkdtempSync(join(tmpdir(), "partial owner "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { rows } from "./catalog";
export function main(): void {
    const items = rows();
    if (items.len() !== 1) throw new Error("rows");
}`,
    );
    writeFileSync(
        join(cwd, "src/catalog.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({category:"owner",release:"platform"}),
    {constructor:native({thread:"any",requires:"nothing",fails:false,reenters:false})});
export declare class Item { private constructor(); }
attr(native({thread:"any",requires:"nothing",fails:false,reenters:false}));
export declare function rows(): Item[];`,
    );
    writeFileSync(join(cwd, "src/catalog.cs"), "public static partial class catalog {}");
    const part = join(cwd, "src/part.cs");
    const source = `public static partial class catalog {
    public sealed class Item : System.IDisposable { public void Dispose() {} }
    public static Item[] rows() => [new Item()];
}`;
    writeFileSync(part, source);
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj"], { cwd, timeout: 60000 });
    writeFileSync(part, source.replace("Item[] rows", "Item[] other"));
    assert.match(invoke(cwd, "build", 1), /CSHARP_LINK.*missing public static member/);
    writeFileSync(part, source.replace("Item[] rows", "System.IDisposable[] rows"));
    assert.match(invoke(cwd, "build", 1), /CSHARP_LINK.*expected catalog.Item\[\].*found System.IDisposable\[\]/);
});

test("SDK implicit imports, removals, aliases and conditional symbols determine signatures", () => {
    const cwd = mkdtempSync(join(tmpdir(), "using scope "));
    invoke(cwd, "new", 0);
    application(cwd);
    const project = join(cwd, "Example.csproj");
    const base = readFileSync(project, "utf8");
    function configure(implicit, imports = "", flags = "") {
        writeFileSync(
            project,
            base.replace(
                "</Project>",
                `<PropertyGroup>
  <ImplicitUsings>${implicit}</ImplicitUsings><DefineConstants>$(DefineConstants);${flags}</DefineConstants>
</PropertyGroup><ItemGroup>${imports}</ItemGroup></Project>`,
            ),
        );
    }
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { count } from "./bytes";
export function main(): void {
    const data: uint8[] = [1,2];
    if (count(data.slice(0)) !== 2) throw new Error("bad count");
}`,
    );
    writeFileSync(
        join(cwd, "src/bytes.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({thread:"any",requires:"nothing",fails:false,reenters:false}), {values:native({escapes:"no"})});
export declare function count(values: Slice<uint8>): int32;`,
    );
    const path = join(cwd, "src/bytes.cs");
    writeFileSync(
        path,
        "public static class bytes { public static int count(ReadOnlySpan<byte> values) => values.Length; }",
    );
    configure("enable");
    invoke(cwd, "build", 0);
    configure("disable");
    assert.match(invoke(cwd, "build", 1), /CSHARP_LINK.*ReadOnlySpan.*unresolved/);
    configure("enable", '<Using Remove="System"/>');
    assert.match(invoke(cwd, "build", 1), /CSHARP_LINK.*ReadOnlySpan.*unresolved/);
    writeFileSync(
        path,
        `public static class bytes {
#if PROBE && NET11_0_OR_GREATER
    public static Count count(System.ReadOnlySpan<byte> values) => values.Length;
#else
    public static long count(System.ReadOnlySpan<byte> values) => values.Length;
#endif
}`,
    );
    const alias = '<Using Include="System.Int32" Alias="Count"/>';
    configure("disable", alias);
    assert.match(invoke(cwd, "build", 1), /CSHARP_LINK.*expected int.*found long/);
    configure("disable", alias, "PROBE");
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj"], { cwd, timeout: 60000 });
});

test("a static SDK import supplies a nested provider type", () => {
    const cwd = mkdtempSync(join(tmpdir(), "static using "));
    invoke(cwd, "new", 0);
    application(cwd);
    const project = join(cwd, "Example.csproj");
    writeFileSync(
        project,
        readFileSync(project, "utf8").replace(
            "</Project>",
            '<ItemGroup><Using Include="stamp" Static="true"/></ItemGroup></Project>',
        ),
    );
    writeFileSync(
        join(cwd, "src/stamp.ts"),
        `import { Copy } from "lang:capabilities";
import { attr, native } from "lang:attributes";
attr(native({category:"value"}));
export declare class Stamp implements Copy {}`,
    );
    writeFileSync(join(cwd, "src/stamp.cs"), "public static class stamp { public struct Stamp { public int value; } }");
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import type { Stamp } from "./stamp";
import { attr, native } from "lang:attributes";
attr(native({thread:"any",requires:"nothing",fails:false,reenters:false}));
declare function fetch(): Stamp;
export function main(): void { const value = fetch(); }`,
    );
    writeFileSync(join(cwd, "src/main.cs"), "public static class main { public static Stamp fetch() => default; }");
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["run", "--project", "Example.csproj"], { cwd, timeout: 60000 });
});

test("a provider references another provider and both compile the same linked source", () => {
    const cwd = mkdtempSync(join(tmpdir(), "project links "));
    invoke(cwd, "new", 0);
    application(cwd);
    const app = join(cwd, "Example.csproj");
    const a = join(cwd, "node_modules", "alpha");
    const b = join(cwd, "node_modules", "beta");
    const dependency = { alpha: "1.0.0" };
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ dependencies: { ...dependency, beta: "1.0.0" } }));
    writeFileSync(
        app,
        readFileSync(app, "utf8").replace(
            "</ItemGroup>",
            '<ProjectReference Include="node_modules/beta/beta.csproj"/></ItemGroup>',
        ),
    );
    for (const [folder, name] of [
        [a, "alpha"],
        [b, "beta"],
    ]) {
        mkdirSync(join(folder, "src"), { recursive: true });
        writeFileSync(
            join(folder, "package.json"),
            JSON.stringify({
                name,
                version: "1.0.0",
                dependencies: folder === b ? dependency : {},
            }),
        );
        writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ name: name + ":", targets: ["csharp"] }));
        writeFileSync(
            join(folder, name + ".csproj"),
            `<Project Sdk="Microsoft.NET.Sdk">
<PropertyGroup><TargetFramework>net11.0</TargetFramework><DefineConstants>${name}</DefineConstants></PropertyGroup>
<ItemGroup><Compile Include="../common.cs" Link="common.cs"/>
${folder === b ? '<ProjectReference Include="../alpha/alpha.csproj"/>' : ""}
</ItemGroup></Project>`,
        );
        writeFileSync(join(folder, "src/index.cs"), `namespace ${name}; public static partial class index {}`);
    }
    writeFileSync(
        join(cwd, "node_modules/common.cs"),
        `#if alpha
namespace alpha;
public static partial class index {
    public sealed class Ticket {}
    public static Ticket issue() => new Ticket();
}
#elif beta
namespace beta;
public static partial class index {
    public static int use(alpha.index.Ticket item) => item != null ? 17 : 0;
}
#endif`,
    );
    writeFileSync(
        join(a, "src/index.ts"),
        `import { Copy } from "lang:capabilities";
import { attr, native } from "lang:attributes";
attr(native({category:"handle",identity:true}),
    {constructor:native({thread:"program", requires:"nothing", fails:false, reenters:false})});
export declare class Ticket implements Copy { private constructor(); }
attr(native({thread:"program", requires:"nothing", fails:false, reenters:false}));
export declare function issue(): Ticket;`,
    );
    writeFileSync(
        join(b, "src/index.ts"),
        `import type { Ticket } from "alpha:index";
import { attr, native } from "lang:attributes";
attr(native({thread:"program", requires:"nothing", fails:false, reenters:false}));
export declare function use(item: Ticket): int32;`,
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { issue } from "alpha:index";
import { use } from "beta:index";
export function main(): void { if (use(issue()) !== 17) throw new Error("ticket"); }`,
    );
    const other = mkdtempSync(join(tmpdir(), "relocated links "));
    cpSync(cwd, other, { recursive: true });
    const manifests = [cwd, other].map(root => {
        execFileSync("dotnet", ["restore", "Example.csproj", "-m:1"], { cwd: root, timeout: 60000 });
        invoke(root, "build", 0);
        return readFileSync(join(root, "out/csharp/manifest.json"), "utf8");
    });
    assert.equal(manifests[0], manifests[1]);
    assert.match(manifests[0], /alpha@1\.0\.0\/\.\.\/common\.cs/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--no-restore"], { cwd, timeout: 90000 });
});

test("the SDK chooses compatible targets for ordinary project references", () => {
    const cwd = mkdtempSync(join(tmpdir(), "frameworks "));
    invoke(cwd, "new", 0);
    application(cwd);
    const app = join(cwd, "Example.csproj");
    const references = [];
    for (const [name, targets] of [
        ["older", "net8.0"],
        ["standard", "netstandard2.0"],
        ["both", "net8.0;net11.0"],
    ]) {
        const folder = join(cwd, "node_modules", name);
        mkdirSync(folder, { recursive: true });
        const tag = targets.includes(";") ? "TargetFrameworks" : "TargetFramework";
        writeFileSync(
            join(folder, name + ".csproj"),
            `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup>
            <${tag}>${targets}</${tag}></PropertyGroup></Project>`,
        );
        references.push(`<ProjectReference Include="node_modules/${name}/${name}.csproj"/>`);
        if (name === "both") {
            writeFileSync(
                join(folder, "Stamp.cs"),
                `#if NET11_0
public static class stamp { public struct Stamp { public int value; } }
#endif`,
            );
        }
    }
    writeFileSync(app, readFileSync(app, "utf8").replace("</ItemGroup>", references.join("\n") + "</ItemGroup>"));
    writeFileSync(
        join(cwd, "src/stamp.ts"),
        `import { Copy } from "lang:capabilities";
import { attr, native } from "lang:attributes";
attr(native({category:"value"}));
export declare class Stamp implements Copy {}`,
    );
    writeFileSync(join(cwd, "src/stamp.cs"), "// stamp.Stamp comes from the referenced assembly.");
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import type { Stamp } from "./stamp";
import { attr, native } from "lang:attributes";
attr(native({thread:"any",requires:"nothing",fails:false,reenters:false}));
declare function fresh(): Stamp;
export function main(): void { const value = fresh(); }`,
    );
    writeFileSync(
        join(cwd, "src/main.cs"),
        "public static class main { public static stamp.Stamp fresh() => default; }",
    );
    invoke(cwd, "build", 0);
    execFileSync("dotnet", ["build", app, "-m:1"], { cwd, timeout: 120000, encoding: "utf8" });
    execFileSync("dotnet", ["run", "--project", app, "--no-build"], { cwd, timeout: 30000, encoding: "utf8" });
});

test("unchanged field arguments borrow native storage until the reader returns", () => {
    const cwd = mkdtempSync(join(tmpdir(), "spare text "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/native.ts"),
        `import { attr, native } from "lang:attributes";
attr(native({fails:false, reenters:false, thread:"any", requires:"nothing"}), {text:native({escapes:"no"})});
export declare function unit(text:string, at:uint32):uint32;`,
    );
    writeFileSync(
        join(cwd, "src/native.cs"),
        `public static class native {
    public static uint unit(string text, uint at) => text[(int)at];
}`,
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { reference } from "lang:classes";
import { unit } from "./native";
function local(text: string, at: uint32): uint32 { return text.byteCount + at; }
class Kept {
    readonly source: string;
    at: uint32;
    constructor(source: string) { this.source = source; this.at = 0; }
    readNative(): uint32 { return unit(this.source, this.at); }
    mutNative(this: mut<Kept>): uint32 { return unit(this.source, this.at); }
    readPlain(): uint32 { return local(this.source, this.at); }
    mutPlain(this: mut<Kept>): uint32 { return local(this.source, this.at); }
}
class View {
    readonly source: borrow<string, source>;
    at: uint32;
    constructor(source: string) { this.source = source; this.at = 0; }
    readNative(): uint32 { return unit(this.source, this.at); }
    mutNative(this: mut<View>): uint32 { return unit(this.source, this.at); }
    readPlain(): uint32 { return local(this.source, this.at); }
    mutPlain(this: mut<View>): uint32 { return local(this.source, this.at); }
}
@reference class Ticket {
    source: string;
    constructor(source: string) { this.source = source; }
    read(): uint32 { return local(this.source, 1); }
}
export function main(): void {
    let kept = new Kept("a");
    if (kept.readNative() !== 97 || kept.mutNative() !== 97) throw new Error("native");
    if (kept.readPlain() !== 1 || kept.mutPlain() !== 1) throw new Error("plain");
    let view = new View("a");
    if (view.readNative() !== 97 || view.mutNative() !== 97) throw new Error("native view");
    if (view.readPlain() !== 1 || view.mutPlain() !== 1) throw new Error("plain view");
    const ticket = new Ticket("a" + kept.source);
    if (ticket.read() !== 3) throw new Error("object");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    // The caller also concatenates a field to form the ticket's text.
    // Only the reading methods are candidates for spare call inputs.
    const readers = [...code.matchAll(/internal static uint F\d+\([^]*?\n    \}/g)].map(m => m[0]).join("\n");
    assert.equal(readers.match(/ = ref v\d+\.f0(?:\.Value)?;/g)?.length, 8);
    assert.match(readers, / = ref v\d+\.Data<T\d+>\(\)\.f0;/);
    assert.doesNotMatch(readers, /\.f0(?:\.Value)?\.Copy\(\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release"], { cwd, timeout: 90000 });
});

test("only a single loan to byteCount can consume a slice or decimal width directly", () => {
    const cwd = mkdtempSync(join(tmpdir(), "placed counts "));
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function count(line: string, i: int32): uint32 {
    const a = line.find("{");
    const b = line.find("}");
    if (a === null || b === null) return 0;
    const kept = line.slice(a,b);
    if (kept.byteCount === 0 || kept !== "{🌙") throw new Error("kept");
    return line.slice(a,b).byteCount + \`\${i}\`.byteCount;
}
function digits(i: uint32): uint32 { return \`\${i}\`.byteCount; }
function reversed(line: string): uint32 {
    const a = line.find("{");
    const b = line.find("}");
    if (a !== null && b !== null) {
        try { return line.slice(b,a).byteCount; } catch (e) { return 8; }
    }
    return 0;
}
export function main():void {
    if (count("{🌙}",-123) !== 9) throw new Error("count");
    if (digits(1000) !== 4) throw new Error("unsigned");
    if (reversed("{}") !== 8) throw new Error("lost order check");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.match(code, /Text\.Slice\(/);
    assert.equal(code.match(/Text\.SliceByteCount\(/g)?.length, 2);
    assert.match(code, /Text\.DecimalWidth\(/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release"], { cwd, timeout: 90000 });
});

test("a synchronous cursor steps in place and literal division keeps exceptional cases guarded", () => {
    const cwd = mkdtempSync(join(tmpdir(), "direct operators "));
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Sequence } from "lang:sequences";
function* values(n: owned<int64>): Sequence<int64> {
    yield n / 2;
    yield n % 2;
}
function forwarded(input: owned<Sequence<int64>>): int64 {
    let total: int64 = 0;
    for (const item of move(input)) total += item;
    return total;
}
function variable(x: int64, d: int64): int64 { return x / d; }
export function main(): void {
    let sum: int64 = 0;
    for (const value of values(9)) sum += value;
    if (forwarded(values(9)) !== 5) throw new Error("cursor");
    if (sum !== 5 || variable(10, 2) !== 5) throw new Error("arithmetic");
    for (const value of values(8)) { if (value === 4) break; }
    try { variable(8, 0); } catch (error) { return; }
    throw new Error("missing zero check");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.equal(code.match(/\.MoveNext\(out turn/g)?.length, 3);
    assert.equal(code.match(/\.Step\(out turn/g)?.length, 3);
    assert.equal(code.match(/finally \{ if \(!more\d+\) v\d+\.End\(\); \}/g)?.length, 3);
    assert.doesNotMatch(code, /!\.Current;/);
    assert.doesNotMatch(code, /\.Take\(\)\.Next\(\)/);
    assert.equal(code.match(/Number\.Divide\(/g)?.length, 1);
    assert.match(code, /v\d+ % unchecked/);
    assert.match(code, /v\d+ \/ unchecked/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release"], { cwd, timeout: 90000 });
});

test("a text comparison reads an immutable input field without acquiring it", () => {
    const cwd = mkdtempSync(join(tmpdir(), "field comparison "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `type Path = { root: string };
function same(path: Path, dir: string): boolean { return dir === path.root; }
export function main(): void {
    const p: Path = { root: "/" };
    if (!same(p, "/") || same(p, "a")) throw new Error("comparison");
}`,
    );
    invoke(cwd, "build", 0);
    const code = moduleSource(cwd);
    assert.match(code, /Text\.Equal\([^,]+, v0\.f0\)/);
    assert.doesNotMatch(code, /v0\.f0\.Copy\(\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release"], { cwd, timeout: 90000 });
});
