// LLD 11. The shared fixture owns action construction. Only the input
// variables and observed results of this C# client are local to this test.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { bootstrap } from "../../../build/bootstrap.mjs";
import { commandPackage, host, root } from "../../../build/command-package.mjs";

async function emit(out) {
    const { sources, links } = await commandPackage(false);
    const shared = "test/program/machine.tsonic.ts";
    const fixture = await readFile(join(host, shared), "utf8");
    sources.set(shared, fixture.replaceAll('from "../../src/', 'from "../../frontend/'));
    const client = "test/cases/machine.tsonic.ts";
    sources.set("backend/" + client, await readFile(join(root, "test/programs/cases/machine.tsonic.ts"), "utf8"));
    await bootstrap("build", sources, links, { ["src/backend/" + client]: ["fixtureProgram"] }, out);
    const manifest = JSON.parse(await readFile(join(out, "manifest.json"), "utf8"));
    const row = manifest.exports.find(item => item.name === "fixtureProgram");
    assert.ok(row);
    const output = await import(pathToFileURL(join(out, row.module)));
    const sdk = process.env.DOTNET_ROOT || join(process.env.HOME, ".dotnet");
    const runtime = join(sdk, "packs", "Microsoft.NETCore.App.Ref", "11.0.0", "ref", "net11.0", "System.Runtime.dll");
    return output.fixtureProgram(runtime).split("\n");
}

async function project(stage, [files, ...lines]) {
    const calls = lines.splice(0, 41);
    const template = await readFile(new URL("Machine.cs.in", import.meta.url), "utf8");
    const reached = new Set();
    const source = template.replace(/@(\d+)\(([^)]*)\)/g, (_, id, names) => {
        reached.add(Number(id));
        const args = names.split(",");
        return calls[id].replace(/\barg(\d+)\b/g, (_, index) => {
            assert.ok(args[index], "Missing argument for " + id);
            return args[index];
        });
    });
    assert.equal(reached.size, 41);
    for (const path of files.split(",")) {
        await copyFile(join(root, "runtime", path), join(stage, basename(path)));
    }
    await writeFile(join(stage, "Messages.cs"), lines.join("\n"));
    await writeFile(join(stage, "Machine.cs"), source);
    await writeFile(
        join(stage, "Machine.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net11.0</TargetFramework>
    <Nullable>enable</Nullable>
    <AllowUnsafeBlocks>false</AllowUnsafeBlocks>
  </PropertyGroup>
</Project>`,
    );
}

test("SA emits and runs every closed machine action", async () => {
    const stage = await mkdtemp(join(tmpdir(), "machine-"));
    try {
        await project(stage, await emit(join(stage, "printer")));
        const options = { cwd: stage, stdio: "inherit", timeout: 120000 };
        execFileSync(
            "dotnet",
            ["build", "--disable-build-servers", "-m:1", "-p:UseSharedCompilation=false", "-v:q"],
            options,
        );
        execFileSync("dotnet", ["bin/Debug/net11.0/Machine.dll"], options);
    } finally {
        await rm(stage, { recursive: true, force: true });
    }
});
