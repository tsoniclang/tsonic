import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { application } from "../support/project.mjs";

function run(source) {
    const cwd = mkdtempSync(join(tmpdir(), "union transfer "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(join(cwd, "src/main.ts"), source);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const report = execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release"], { cwd, timeout: 60000, encoding:"utf8" });
    assert.doesNotMatch(report, /warning [A-Z]+[0-9]+/);
    const folder = join(cwd, "out/csharp/generated");
    return readdirSync(folder).filter(name => name.endsWith(".cs"))
        .map(name => readFileSync(join(folder, name), "utf8")).join("\n");
}

test("a moved union can be filled again and ended", () => {
    const code = run(`function label(i: string): string | null { return "name" + i; }
export function main(): void {
    let a = label("1");
    const b = move(a);
    a = label("2");
    if (a === null || b === null || a !== "name2" || b !== "name1") throw new Error("transfer");
}`);
    assert.match(code, /Take\(\) \{ var value = this; Tag = 0; return value;/);
});

test("reading and copying a union preserve independent claims", () => {
    const code = run(`function duplicate(x: string | int32 | null): string | int32 | null { return copy(x); }
export function main(): void {
    const n = "7";
    const a: string | int32 | null = "name" + n;
    const b = duplicate(a);
    const c = copy(b);
    const d = duplicate(7);
    if (!is<string>(c) || c !== "name7" || !is<int32>(d) || d !== 7 || duplicate(null) !== null) throw new Error("copy");
}`);
    assert.match(code, /result\.Data\.a\d+ = loan\.As<Text>\(\)\.Copy\(\)/);
    assert.match(code, /result\.Data\.a\d+ = Data\.a\d+\.Copy\(\)/);
});

test("a forwarded union remains protected through the return edge", () => {
    const code = run(`function name(n: string): string | null { return "row" + n; }
function forward(n: string): string | null { return name(n); }
export function main(): void {
    const value = forward("7");
    if (value === null || value !== "row7") throw new Error("forward");
}`);
    assert.match(code, /v(\d+)\.Set\(F\d+\([^;]+;\s+goto L\1_give;/);
});

test("a union with only move-only payloads has no unreachable materialization tail", () => {
    const code = run(`function list(): int32[] | null { return [1]; }
export function main(): void {
    const items = list();
    if (items === null || items[0] !== 1) throw new Error("missing list");
}`);
    assert.match(code, /Read\(UnionLoan loan\)/);
    assert.doesNotMatch(code, /result.Tag = loan.Tag/);
});
