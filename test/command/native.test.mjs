import { application } from "../support/project.mjs";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";

function invoke(cwd, action, status) {
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [entry, action], { cwd, encoding: "utf8" });
    if (result.error) throw result.error;
    const report = result.stdout + result.stderr;
    assert.equal(result.status, status, report);
    return report;
}

test("a type-only import selects the provider value even with no visible fields", () => {
    const cwd = mkdtempSync(join(tmpdir(), "native opaque "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(join(cwd, "src/main.ts"), `import type { Stamp } from "./stamp";
function absent(): Stamp | null { return null; }
export function main(): void {
    const a: Stamp | null = absent();
    const entries: Stamp[] = [];
    if (entries.count !== 0 || a !== null) throw new Error("unexpected value");
}`);
    writeFileSync(join(cwd, "src/stamp.ts"), "export declare class Stamp implements ImplicitlyCopyable {}");
    writeFileSync(join(cwd, "src/stamp.rules.json"), JSON.stringify({ Stamp: { category: "value" } }));
    const supplier = body => writeFileSync(join(cwd, "src/stamp.cs"), `public static class stamp { ${body} }`);
    supplier("public readonly struct Stamp(long bits) { public long Read() => bits; }");
    invoke(cwd, "build", 0);
    const types = readFileSync(join(cwd,"out/csharp/generated/Types0.cs"),"utf8");
    assert.match(types, /global::stamp\.Stamp/);
    supplier("public struct Stamp { public string Name; }");
    assert.match(invoke(cwd, "check", 1), /stamp\.ts:1:.*CSHARP_LINK.*unmanaged struct/);
});

test("a provider scalar read keeps its verified origin through forwarding", () => {
    const cwd = mkdtempSync(join(tmpdir(), "native scalar "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(join(cwd,"src/Loan.ts"), "export declare function id(x: int32): borrow<int32, x>;");
    writeFileSync(join(cwd,"src/Loan.rules.json"), JSON.stringify({
        id: { thread: "any", requires: "nothing", fails: false, inputs: [{ escapes: "result" }] }
    }));
    writeFileSync(join(cwd,"src/Loan.cs"), "public static class Loan { public static int id(int x) => x; }");
    writeFileSync(join(cwd,"src/main.ts"), `import { id } from "./Loan";
function forward(x: int32): borrow<int32, x> { return id(x); }
export function main(): void {
    const x: int32 = 42;
    if (forward(x) !== x) throw new Error("wrong read");
}`);
    invoke(cwd, "build", 0);
    const adapter = readFileSync(join(cwd,"out/csharp/generated/M0.cs"),"utf8");
    const report = execFileSync("dotnet",["run","--project","Example.csproj","-c","Release"],{cwd,timeout:90000,encoding:"utf8"});
    assert.doesNotMatch(report,/warning [A-Z]+[0-9]+/);
    assert.match(adapter, /static int N[0-9]+\(/);
    assert.doesNotMatch(adapter, /Address\.Of\(in .*\.id\(/);
});

test("a mismatched native result points at the declaration and keeps the last output", () => {
    const cwd = mkdtempSync(join(tmpdir(), "csharp result mismatch "));
    invoke(cwd, "new", 0);
    application(cwd);
    writeFileSync(join(cwd, "src/main.ts"), 'import { answer } from "./probe";\n' +
        'export function main(): void { if (answer() !== 42) throw new Error("result"); }');
    writeFileSync(join(cwd, "src/probe.ts"), "export declare function answer(): int32;");
    writeFileSync(join(cwd, "src/probe.rules.json"), JSON.stringify({
        answer: { thread: "any", requires: "nothing", fails: false, inputs: [] },
    }));
    const put = result => writeFileSync(join(cwd, "src/probe.cs"),
        `public static class probe { public static ${result} answer() => 42; }`);
    put("int");
    invoke(cwd, "build", 0);
    const path = join(cwd, "out/csharp/manifest.json");
    const before = readFileSync(path, "utf8");
    put("long");
    for (const action of ["check", "build"]) {
        const report = invoke(cwd, action, 1);
        assert.match(report, /probe\.ts:1:.*CSHARP_LINK/);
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
    writeFileSync(join(cwd, "src/main.ts"), `import { add } from "./probe";
export function main(): void { if (add(2, 3) !== 5) throw new Error("sum"); }`);
    writeFileSync(join(cwd, "src/probe.ts"), "export declare function add(a: int32, b: int32): int32;");
    writeFileSync(join(cwd, "src/probe.rules.json"), JSON.stringify({
        add: { thread: "any", requires: "nothing", fails: false, inputs: [{}, {}] }
    }));
    writeFileSync(join(cwd, "src/probe.cs"), `public static class probe {
        public static int add(int a, long b) => a + (int)b;
        public static long add(byte a, int b) => a + b;
    }`);
    const report = invoke(cwd, "check", 1);
    assert.match(report, /probe\.ts:1:.*CSHARP_LINK.*add.*input 2.*expected int.*found long/);
});
