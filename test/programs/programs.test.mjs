import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

test("compile and run a scalar call and branch from another directory", () => {
    const root = mkdtempSync(join(tmpdir(), "csharp project "));
    const cwd = join(root, "app");
    mkdirSync(join(cwd, "src"), { recursive: true });
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(join(cwd, "src/main.ts"), `function invert(value: boolean): boolean {
    if (value) return false;
    return true;
}
export function main(): void {
    let flag = true;
    flag = invert(flag);
    while (flag) {}
}
`);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const output = join(cwd, "out/csharp");
    const code = readFileSync(join(output, "generated/M0.cs"), "utf8");
    assert.match(code, /#line .*main\.ts/);
    assert.match(code, /if \(/);
    const publish = join(root, "publish");
    execFileSync("dotnet", ["publish", join(output, "Tsonic.Program.csproj"), "-c", "Release", "-o", publish], { cwd: root });
    execFileSync(join(publish, "Tsonic.Program"), [], { cwd: root, timeout: 10000 });
});
