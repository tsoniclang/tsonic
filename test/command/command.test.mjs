import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import test from "node:test";

function invoke(cwd, action, status) {
    const entry = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [entry, action], { cwd, encoding: "utf8" });
    if (result.error) throw result.error;
    const report = result.stdout + result.stderr;
    assert.equal(result.status, status, report);
    return report;
}

test("new, check, build, source finding and refusal preserve the last good output", () => {
    const cwd = mkdtempSync(join(tmpdir(), "csharp command "));
    invoke(cwd, "new", 0);
    assert.match(readFileSync(join(cwd, "app.csproj"), "utf8"), /<TargetFramework>net11\.0</);
    assert.deepEqual(JSON.parse(readFileSync(join(cwd, "tsconfig.csharp.json"))).compilerOptions.moduleSuffixes, [".csharp", ""]);
    const source = join(cwd, "src/main.ts");
    writeFileSync(source, "export function main(): void {}");
    invoke(cwd, "check", 0);
    const file = join(cwd, "out/csharp/generated/M0.cs");
    assert.equal(existsSync(file), false);
    assert.match(invoke(cwd, "build", 0), /dotnet publish .*Tsonic\.Program\.csproj/);
    const before = readFileSync(file, "utf8");
    assert.match(before, /internal static void F[0-9]+\(\)/);
    writeFileSync(source, "export function main(): void { missing(); }");
    const report = invoke(cwd, "check", 1);
    assert.match(report, /main\.ts/);
    assert.doesNotMatch(report, /CSHARP_/);
    writeFileSync(source, "export async function main(): Promise<void> {}");
    assert.match(invoke(cwd, "build", 1), /CSHARP_UNSUPPORTED/);
    assert.equal(readFileSync(file, "utf8"), before);
});
