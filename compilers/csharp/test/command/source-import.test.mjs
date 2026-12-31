import { commandPackage, compilerImports } from "../../build/command-package.mjs";
import { application, moduleSource, sdkTargets } from "../support/project.mjs";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import test from "node:test";

function project(main, first = "reader/packages/assets.cs") {
    const cwd = temporaryDirectory("ordinary source ");
    application(cwd);
    for (const dir of ["left", "right"]) {
        mkdirSync(join(cwd, "src", dir), { recursive: true });
    }
    copyFileSync(first, join(cwd, "src/left/tools.cs"));
    copyFileSync("test/cost/waits/clock.cs", join(cwd, "src/right/tools.cs"));
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), main);
    return cwd;
}

function build(cwd) {
    const tool = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [tool, "build"], { cwd, timeout: 60000, encoding: "utf8" });
    return { status: result.status, output: result.stdout + result.stderr };
}

test("explicit C# sources use the checked file, real owner and public methods across aliases", () => {
    const cwd = project(`
import { backend_libraries_packages_assets as Files } from "./left/tools.cs";
import { Restored } from "./again";
import { clock as Turns } from "./right/tools.cs";
import { isEmpty } from "common:text";
export async function main(): Task<void> {
    const bytes = Files.image("src/main.ts", 4096);
    if (Restored.digest(bytes).isEmpty()) throw new Error("wrong value");
    await Turns.tick();
    if (Turns.Turns() !== 1) throw new Error("clock");
}`);
    writeFileSync(
        join(cwd, "src/again.ts"),
        'export { backend_libraries_packages_assets as Restored } from "./left/tools.cs";',
    );
    for (let i = 0; i < 2; ++i) {
        const result = build(cwd);
        assert.equal(result.status, 0, result.output);
        const source = moduleSource(cwd);
        assert.match(source, /backend_libraries_packages_assets\.@image\(/);
        assert.match(source, /backend_libraries_packages_assets\.@digest\(/);
        assert.match(source, /clock\.@tick\(/);
    }
    execFileSync(
        "dotnet",
        ["run", "--project", "Example.csproj", "--disable-build-servers", "-c", "Release", ...sdkTargets(cwd)],
        {
            cwd,
            timeout: 60000,
        },
    );
});

test("explicit C# sources cannot import a public name from a sibling tree", () => {
    const cwd = project(`import { clock } from "./left/tools.cs";
export function main(): void { clock.Turns(); }`);
    const result = build(cwd);
    assert.notEqual(result.status, 0);
    assert.match(result.output, /clock/);
});

test("explicit C# sources reject invalid compilation units at the import", () => {
    const cwd = project(
        `import { backend_libraries_packages_assets as Files } from "./left/tools.cs";
export function main(): void { Files.image("abc", 42); }`,
        "reader/packages/assets.ts",
    );
    const result = build(cwd);
    assert.notEqual(result.status, 0);
    assert.match(result.output, /tools\.cs.*error CS\d+/);
});

test("the C# compiler catalog preserves negative zero and the smallest single through BitConverter", async () => {
    const cwd = project(`
import { createFloatCodec, packFloat, unpackFloat } from "./frontend/platform/ieee";
import { NumericBits } from "./frontend/platform/bits";
import { wideInteger, wideLength, signedWide, unsignedWide, compareWide, wideBits, truncateWide } from "./frontend/platform/wide";
export function main(): void {
    const all = wideInteger(new NumericBits(0, 0, 0xffff_ffff, 0xffff_ffff));
    const minus = signedWide(all, 64);
    const restored = unsignedWide(minus, 64);
    const words = wideBits(minus);
    if (wideLength(all) !== 64 || compareWide(all, restored) !== 0) throw new Error("width");
    if (words.word3 !== 0xffff_ffff || words.word2 !== 0xffff_ffff) throw new Error("words");
    if (truncateWide(1.0 / 0.0) !== null) throw new Error("infinity");
    let codec = createFloatCodec();
    const negative = unpackFloat(codec, new NumericBits(0, 0, 0x8000_0000, 0), false);
    const bits = packFloat(codec, negative, false);
    const smallest = unpackFloat(codec, new NumericBits(0, 0, 0, 1), true);
    const single = packFloat(codec, smallest, true);
    if (bits.word2 !== 0x8000_0000 || bits.word3 !== 0 || single.word3 !== 1) throw new Error("bits");
}`);
    const { sources } = await commandPackage(true);
    writeFileSync(
        join(cwd, "tsonic.json"),
        JSON.stringify({ main: "src/main.ts", targets: ["csharp"], autoImport: compilerImports }),
    );
    mkdirSync(join(cwd, "src/frontend/platform"), { recursive: true });
    for (const file of ["ieee.ts", "bitcast.ts", "bits.ts", "core.ts", "wide.ts", "words.ts"]) {
        const path = "frontend/platform/" + file;
        writeFileSync(join(cwd, "src", path), sources.get(path));
    }
    const result = build(cwd);
    assert.equal(result.status, 0, result.output);
    execFileSync(
        "dotnet",
        ["run", "--project", "Example.csproj", "--disable-build-servers", "-c", "Release", ...sdkTargets(cwd)],
        {
            cwd,
            timeout: 60000,
        },
    );
});

test("metadata operator names produce a diagnostic at the call", () => {
    const cwd = project(`import { BigInteger } from "System.Numerics";
export function main(): void {
    const x = new BigInteger(int32(3));
    const y = BigInteger.op_LeftShift(x, int32(2));
}`);
    const result = build(cwd);
    assert.notEqual(result.status, 0);
    assert.match(result.output, /main\.ts.*CLR operator op_LeftShift cannot be called as a C# method/);
});

test("an explicit raw file is checked and compiled separately from ordinary source", () => {
    const imports = `import { Counter } from "./left/tools.cs";
import { attr, native } from "lang:attributes";`;
    const declaration = condition => `attr(native({ binds: Counter.Next, thread: "program"${condition} }),
    { n: native({ escapes: "no" }) });
declare function next(n: int32): int32;`;
    const main = `${imports}
import { unsafe } from "lang:unsafe";
${declaration(', requires: { text: "Supply a value below the maximum." }')}
export function main(): void {
    if (unsafe(() => next(41)) !== 42) throw new Error("raw result");
}`;
    const cwd = project(main);
    const app = join(cwd, "Example.csproj");
    writeFileSync(
        app,
        readFileSync(app, "utf8").replace(
            "</Project>",
            '<ItemGroup><Using Include="Plain" Static="true"/><Using Include="System.Int32" Alias="Count"/></ItemGroup></Project>',
        ),
    );
    const native = join(cwd, "src/left/tools.cs");
    const ordinary = join(cwd, "src/right/tools.cs");
    const source = `public static class Counter {
    public static unsafe int Next(int n) { int* p = &n; return *p + 1; }
}`;
    writeFileSync(native, source);
    writeFileSync(ordinary, 'public class Plain { public const string Text = "unsafe"; }');
    const result = build(cwd);
    assert.equal(result.status, 0, result.output);
    const directives = join(cwd, "out/csharp/generated/RawUsings.cs");
    const selected = readFileSync(directives, "utf8");
    assert.equal(selected, "global using Count = global::System.Int32;");
    const target = join(cwd, "out/csharp/Tsonic.targets");
    const compile = () =>
        spawnSync(
            "dotnet",
            [
                "build",
                "--disable-build-servers",
                "--no-restore",
                "-p:AllowUnsafeBlocks=false",
                "-p:CustomAfterMicrosoftCommonTargets=" + target,
            ],
            { cwd, timeout: 60000, encoding: "utf8" },
        );
    const built = compile();
    assert.equal(built.status, 0, built.stdout + built.stderr);
    execFileSync("dotnet", ["bin/Debug/net11.0/Example.dll"], { cwd, timeout: 15000 });
    writeFileSync(directives, selected + "\n");
    const revised = compile();
    assert.equal(revised.status, 1);
    assert.match(revised.stdout + revised.stderr, /Changed generated storage operations or raw file .*RawUsings\.cs/);
    writeFileSync(directives, selected);
    writeFileSync(native, source + "\n");
    const changed = compile();
    assert.equal(changed.status, 1);
    assert.match(changed.stdout + changed.stderr, /Changed generated storage operations or raw file/);
    writeFileSync(native, source);
    const safe = condition => `${imports}
${declaration(condition)}
export function main(): void {
    if (next(41) !== 42) throw new Error("raw result");
}`;
    writeFileSync(join(cwd, "src/main.ts"), safe(', requires: "nothing"'));
    const stated = build(cwd);
    assert.equal(stated.status, 0, stated.output);
    writeFileSync(join(cwd, "src/main.ts"), safe(""));
    const unguarded = build(cwd);
    assert.equal(unguarded.status, 1);
    assert.match(unguarded.output, /main\.ts:7:9 UNSAFE01/);
    writeFileSync(join(cwd, "src/main.ts"), main);
    writeFileSync(native, source.replace("int* p", "Plain example = new Plain(); int* p"));
    const cycle = build(cwd);
    assert.equal(cycle.status, 1);
    assert.match(cycle.output, /cannot depend on types from the consuming application/);
});
