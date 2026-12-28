import { application, moduleSource } from "../support/project.mjs";
import assert from "node:assert/strict";
import { spawnSync, execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

function project(main, first = "platform/ieee.cs") {
    const cwd = mkdtempSync(join(tmpdir(), "ordinary source "));
    application(cwd);
    for (const dir of ["left", "right"]) mkdirSync(join(cwd, "src", dir), {recursive: true});
    copyFileSync(first, join(cwd, "src/left/tools.cs"));
    copyFileSync("test/cost/waits/clock.cs", join(cwd, "src/right/tools.cs"));
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), main);
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers"], {cwd, timeout: 60000});
    return cwd;
}

function build(cwd) {
    const tool = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [tool, "build"], {cwd, timeout: 60000, encoding: "utf8"});
    return {status: result.status, output: result.stdout + result.stderr};
}

test("explicit C# sources use the checked file, real owner and public methods across aliases", () => {
    const cwd = project(`
import { frontend_platform_ieee as Bits } from "./left/tools.cs";
import { Restored } from "./again";
import { clock as Turns } from "./right/tools.cs";
export async function main(): Task<void> {
    const bits = Bits.doubleBits(3.5);
    if (Restored.doubleFrom(bits) !== 3.5) throw new Error("wrong value");
    await Turns.tick();
    if (Turns.Turns() !== 1) throw new Error("clock");
}`);
    writeFileSync(join(cwd, "src/again.ts"), 'export { frontend_platform_ieee as Restored } from "./left/tools.cs";');
    for (let i = 0; i < 2; ++i) {
        const result = build(cwd);
        assert.equal(result.status, 0, result.output);
        const source = moduleSource(cwd);
        assert.match(source, /frontend_platform_ieee\.@doubleBits\(/);
        assert.match(source, /frontend_platform_ieee\.@doubleFrom\(/);
        assert.match(source, /clock\.@tick\(/);
    }
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", "-c", "Release"],
        {cwd, timeout: 60000});
});

test("explicit C# sources cannot import a public name from a sibling tree", () => {
    const cwd = project(`import { clock } from "./left/tools.cs";
export function main(): void { clock.Turns(); }`);
    const result = build(cwd);
    assert.notEqual(result.status, 0);
    assert.match(result.output, /clock/);
});

test("explicit C# sources reject invalid compilation units at the import", () => {
    const cwd = project(`import { frontend_platform_ieee as Bits } from "./left/tools.cs";
export function main(): void { Bits.doubleBits(4.5); }`, "platform/ieee.ts");
    const result = build(cwd);
    assert.notEqual(result.status, 0);
    assert.match(result.output, /tools\.cs.*error CS\d+/);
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
