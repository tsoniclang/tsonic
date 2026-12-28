import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { application, moduleSource } from "../support/project.mjs";

function run(source) {
    const cwd = mkdtempSync(join(tmpdir(), "csharp suppliers "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(join(cwd, "src/main.ts"), source);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const code = moduleSource(cwd);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers"], { cwd, timeout: 30000 });
    return code;
}

test("R17 a sole callable goes directly through its saved binding with different environments", () => {
    const code = run(`
function saved(n: int32): (x: int32) => int32 { return move((x: int32) => n + x); }
function apply(f: (x: int32) => int32, x: int32): int32 { return f(x); }
function answer(): int32 { return 42; }
function invoke(f: () => int32): int32 { return f(); }
export function main(): void {
    const first = saved(20);
    const second = saved(30);
    if (apply(first, 22) !== 42 || apply(second, 12) !== 42) throw new Error("environment");
    if (apply(first, 0) !== 20 || invoke(answer) !== 42) throw new Error("sole");
}`);
    assert.doesNotMatch(code, /\bD\d+\(/);
    assert.match(code, /M0\.answer\(/);
});

test("R17 mixed callable alternatives preserve evaluation and dispatch", () => {
    const code = run(`
function add(n: int32): int32 { return n + 1; }
function sub(n: int32): int32 { return n - 1; }
function apply(f: (n: int32) => int32): int32 { return f(40); }
export function main(): void {
    if (apply(add) !== 41 || apply(sub) !== 39) throw new Error("mixed");
}`);
    assert.match(code, /\bD\d+\(/);
});

test("a guard reads a returned fixed array before clearing the temporary", () => {
    run(`function numbers(): int64[3] { return [0, 8, 2]; }
export function main(): void {
    if (numbers()[1] !== 8) throw new Error("cleared");
    if (numbers()[2] === 0) throw new Error("lost");
}`);
});

test("a read of a plain list before a wait has no local end or empty failure handler", () => {
    const code = run(`
function sum(row: int32[]): int32 {
    let total: int32 = 0;
    for (const item of row) total += item;
    return total;
}
function twice(n: int32): int32 { return n + n; }
function use(f: (n: int32) => int32, v: int32): int32 { return f(v); }
async function next(n: int32): Task<int32> { return n + 1; }
export async function main(): Task<void> {
    const n = sum([1, 2, 3]);
    if (use(twice, n) !== 12) throw new Error("known");
    if (await next(n) !== 7) throw new Error("wait");
}`);
    assert.doesNotMatch(code, /finally\s*\{\s*\}|\bcase\d+\s*=/);
    assert.match(code, /\bReady\d+\(/);
});

test("rest text joins accept an empty span and multiple elements", () => {
    run(`function lines(...items: Slice<string>): string { return items.join("/"); }
export function main(): void {
    if (lines() !== "" || lines("a", "b") !== "a/b") throw new Error("join");
}`);
});
