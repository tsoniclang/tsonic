import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, readFileSync, realpathSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import test from "node:test";
import { application } from "../support/project.mjs";

const installation = process.env.TSONIC_CSHARP_INSTALL;
test("installed compiler uses its own runtime from another folder without Node", {
    skip: !installation && "requires a staged native installation"
}, () => {
    const cwd = mkdtempSync(join(tmpdir(),"installed csharp "));
    const home = resolve(installation);
    const command = join(home,"bin/tsonic-csharp");
    // MSBuild evaluates the SDK even for an application with no imports.
    const tools = mkdtempSync(join(tmpdir(),"sdk only "));
    const sdk = process.env.PATH.split(delimiter).map(dir => join(dir, "dotnet")).find(file => {
        try { accessSync(file, constants.X_OK); return true; }
        catch { return false; }
    });
    assert.ok(sdk, "The .NET SDK must be installed");
    symlinkSync(realpathSync(sdk),join(tools,"dotnet"));
    const env = { HOME:cwd, PATH:tools, LC_ALL:"C" };
    assert.equal(spawnSync("node",["--version"],{cwd,env,timeout:5000}).error?.code,"ENOENT");
    const run = action => execFileSync(command,[action],{cwd,env,timeout:90000});
    run("new");
    application(cwd);
    writeFileSync(join(cwd,"src/main.ts"),'export function main(): void { if (!new RegExp("x").test("x")) throw new Error("missing reader"); }');
    run("check");
    run("build");
    const manifest = JSON.parse(readFileSync(join(cwd,"out/csharp/manifest.json"),"utf8"));
    const version = readFileSync(join(home,"share/tsonic-csharp/version"),"utf8").trim();
    assert.equal(manifest.program,"tsonic-csharp " + version);
    assert.ok(manifest.files.includes("runtime/reader/Bridge.cs"));
    assert.ok(!JSON.stringify(manifest).includes(home));
});
