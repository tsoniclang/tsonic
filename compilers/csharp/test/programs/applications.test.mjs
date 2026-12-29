import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { applications, runApplication } from "../../../../tests/programs/applications/run.mjs";
import { application, sdkTargets } from "../support/project.mjs";

const contract = `import { Printer } from "./print.cs";
import { attr, native } from "lang:attributes";
attr(native({ binds: Printer.print, thread: "program", requires: "nothing", fails: false, reenters: false }));
`;
const printer =
    'public static class Printer { public static void print(string text) { try { System.Console.WriteLine(text); } catch (System.Exception failure) { System.Environment.FailFast("output failed", failure); } } }\n';

function runProgram(files, inputs) {
    const cwd = temporaryDirectory("csharp application ");
    application(cwd);
    const slash = { module: "common:pattern", export: "literal" };
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"], slash }));
    mkdirSync(join(cwd, "src"));
    for (const [name, text] of Object.entries(files)) {
        writeFileSync(join(cwd, "src", name), name === "console.ts" ? contract + text : text);
    }
    writeFileSync(join(cwd, "src/print.cs"), printer);
    const options = { cwd, encoding: "utf8", timeout: 60000 };
    const command = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const generated = spawnSync(process.execPath, [command, "build"], options);
    assert.ifError(generated.error);
    assert.equal(generated.status, 0, generated.stdout + generated.stderr);
    const build = spawnSync(
        "dotnet",
        ["build", "Example.csproj", "--no-restore", "--disable-build-servers", "-m:1", ...sdkTargets(cwd)],
        options,
    );
    assert.ifError(build.error);
    assert.equal(build.status, 0, build.stdout + build.stderr);
    const result = spawnSync("dotnet", ["bin/Debug/net11.0/Example.dll", ...inputs], options);
    assert.ifError(result.error);
    return { code: result.status, output: result.stdout, errors: result.stderr };
}

for (const name of applications) {
    test(name, () => runApplication(name, runProgram));
}
