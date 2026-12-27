import { application } from "../support/project.mjs";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

test("unused returned places preserve direct and indirect calls and failures", () => {
    const cwd = mkdtempSync(join(tmpdir(), "csharp places "));
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(join(cwd, "src/main.ts"), `
class Box {
    calls: int32;
    value: int32;
    constructor() { this.calls = 0; this.value = 1; }
}
function slot(box: mut<Box>): mut<int32> {
    box.calls += 1;
    return box.value;
}
function twice(box: mut<Box>): mut<int32> {
    box.calls += 2;
    return box.value;
}
function attempt(box: mut<Box>): mut<int32> {
    box.calls += 1;
    if (box.calls > 0) throw new Error("slot");
    return box.value;
}
export function direct(): int32 {
    let box = new Box();
    { let unused: mut<int32> = slot(box); }
    return box.calls;
}
export function indirect(flag: boolean): int32 {
    let box = new Box();
    const fn: (input: mut<Box>) => mut<int32> = flag ? slot : twice;
    { let unused: mut<int32> = fn(box); }
    return box.calls;
}
export function chain(): int32 {
    let box = new Box();
    { let a: mut<int32> = slot(box); let b: mut<int32> = a; let c: mut<int32> = b; c = 7; }
    return box.calls * 10 + box.value;
}
export function failed(): int32 {
    let box = new Box();
    try { let unused: mut<int32> = attempt(box); }
    catch (error) { return box.calls; }
    return -1;
}
export function main(): void {
    if (direct() !== 1) throw new Error("direct");
    if (indirect(true) !== 1 || indirect(false) !== 2) throw new Error("indirect");
    if (chain() !== 17) throw new Error("chain");
    if (failed() !== 1) throw new Error("failure");
}
`);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 30000 });
    execFileSync("dotnet", ["run", "--project", "Example.csproj"], { cwd, timeout: 45000 });
});
