import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, copyFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { engine } from "../support/adapter.mjs";

const api = await engine();
const runtime = process.env.TSONIC_CSHARP_RUNTIME ?? resolve("runtime");

function compile(source) {
    const project = api.createProject(true);
    api.limitSource(project, 1, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addModule(project, "app", "main.ts", Buffer.from(source));
    api.addRoot(project, "app", "main.ts");
    const checked = api.checkSource(project);
    assert.equal(checked.issue, null);
    assert.equal(checked.limit, null);
    assert.deepEqual(checked.diagnostics, []);
    assert.ok(checked.program);
    const output = api.emitCSharp(checked.program, api.createOptions());
    assert.equal(output.diagnostic, null);
    assert.ok(output.project);
    return output.project;
}

function run(output) {
    const cwd = mkdtempSync(join(tmpdir(), "csharp-entry-"));
    const destination = name => {
        const path = join(cwd, name);
        mkdirSync(dirname(path), { recursive: true });
        return path;
    };
    for (const { path, text } of output.files) {
        writeFileSync(destination(path), text);
    }
    for (const name of output.runtime) {
        copyFileSync(join(runtime, name), destination("runtime/" + name));
    }
    writeFileSync(
        destination("Entry.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <OutputType>Exe</OutputType>
    <Nullable>enable</Nullable>
  </PropertyGroup>
</Project>
`,
    );
    const options = { cwd, encoding: "utf8", timeout: 60000 };
    const build = spawnSync(
        "dotnet",
        ["build", "Entry.csproj", "--disable-build-servers", "-m:1", "--nologo"],
        options,
    );
    assert.ifError(build.error);
    assert.equal(build.status, 0, build.stdout + build.stderr);
    const result = spawnSync("dotnet", ["bin/Debug/net11.0/Entry.dll"], options);
    assert.ifError(result.error);
    return result;
}

for (const expected of [42, 41]) {
    test(`synchronous main comparing twice(21) to ${expected} runs without a driver`, () => {
        const project = compile(`function twice(n: int32): int32 { return n + n; }

export function main(): void {
    if (twice(21) !== ${expected}) {
        throw new Error("answer");
    }
}
`);
        const result = run(project);
        assert.equal(result.status, expected === 42 ? 0 : 1, result.stderr);
        assert.equal(result.stdout, "");
        assert.equal(result.stderr, expected === 42 ? "" : "Error: answer\n");
    });
}
