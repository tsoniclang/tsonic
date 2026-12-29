import { application, moduleSource, sdkTargets } from "../support/project.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import test from "node:test";

test("CLR completion follows the catch, last miss and replacing finalizer", () => {
    const cwd = temporaryDirectory("csharp exits ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `
function score(n: int32): int32 {
    switch (n) {
        case 1: return 9;
        case 2: return 4;
        case 3: return 5;
        default: {}
    }
    return 6;
}
function replace(n: int32): int32 {
    try { return score(n); }
    finally { throw new Error("replacement"); }
}
function handle(n: int32): int32 {
    try { return replace(n); }
    catch (error) {
        if (error.message !== "replacement") throw move(error);
    }
    return score(n);
}
export function main(): void {
    if (handle(1) !== 9 || handle(7) !== 6) throw new Error("lost join");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const code = moduleSource(cwd);
    assert.match(
        code,
        /if \(\(n == 1\)\)[^]*return 9;[^]*if \(\(n == 2\)\)[^]*return 4;[^]*if \(\(n == 3\)\)[^]*return 5;[^]*return 6;/,
    );
    assert.doesNotMatch(code, /default:|if \(pending\d+ != null\)|UnreachableException/);
    execFileSync("dotnet", ["run", "--disable-build-servers", "--project", "Example.csproj", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});
