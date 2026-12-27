import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, readFileSync, realpathSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, relative, resolve } from "node:path";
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

test("embedded reader keeps nullable directives and checks the exact module and export headers", async () => {
    const { embed } = await import("../../scripts/pattern-reader.mjs");
    const { generatedHeader } = await import("../../src/project/files.ts");
    const owner = "Tsonic.Exports.Package_1.Check";
    const source = generatedHeader + "namespace Tsonic.Generated;\n#line default\n";
    for (const file of ["generated/Data0.cs","generated/M0.cs","generated/M_0123_1.cs"]) {
        assert.equal(embed(file,source,owner),generatedHeader+"namespace Tsonic.Generated.PatternReader;\n\n");
        assert.throws(()=>embed(file,source.replace("annotations","warnings"),owner),/Unknown generated reader/);
    }
    const api = generatedHeader + "using Encoded_Program = global::Tsonic.Generated;\nnamespace Tsonic.Exports.Package_1 {\npublic static class @Check\n}\nnamespace Tsonic.Generated {\n";
    assert.equal(embed("generated/Exports.cs",api,owner),generatedHeader +
        "using Encoded_Program = global::Tsonic.Generated.PatternReader;\nnamespace Tsonic.Generated.PatternReader.Exports.Package_1 {\ninternal static class @Check\n}\nnamespace Tsonic.Generated.PatternReader {\n");
    assert.throws(()=>embed("generated/Exports.cs",api.replace("namespace Tsonic.Generated {",""),owner),/Unknown reader exports/);
    assert.throws(()=>embed("generated/Exports.cs",api,owner+"X"),/Unknown reader exports/);
});

test("the prepared SDK inspector works without invoking csc in check or build", async () => {
    const {runtimeSources} = await import("../../scripts/target.mjs");
    const cwd = mkdtempSync(join(tmpdir(),"inspection "));
    const runtime = mkdtempSync(join(tmpdir(),"runtime "));
    const command = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const invoke = (action,env) => spawnSync(process.execPath,[command,action],{cwd,env,encoding:"utf8",timeout:60000});
    const tools = mkdtempSync(join(tmpdir(),"traced sdk "));
    writeFileSync(join(tools,"dotnet"),'#!/bin/sh\nprintf "%s\\n" "$1" >> "$CALLS"\nPATH="$ORIGINAL" exec dotnet "$@"\n',{mode:0o755});
    const env = {...process.env, TSONIC_CSHARP_RUNTIME:relative(cwd,runtime), ORIGINAL:process.env.PATH,
        CALLS:join(cwd,"calls"),PATH:tools+delimiter+process.env.PATH};
    assert.equal(invoke("new",env).status,0);
    application(cwd);
    writeFileSync(join(cwd,"src/main.ts"),'declare function read(): int32;\nexport function main(): void { const n = read(); }');
    writeFileSync(join(cwd,"src/main.rules.json"),JSON.stringify({read:{
        thread:"any",requires:"nothing",fails:false,reenters:false,inputs:[]
    }}));
    writeFileSync(join(cwd,"src/main.cs"),"public static class main { public static int read() => 7; }");
    const missing = invoke("check",env);
    assert.equal(missing.status,1);
    assert.match(missing.stdout+missing.stderr,/CSHARP_PROJECT.*Fields\.dll.*[Rr]einstall/);
    await runtimeSources(runtime);
    const assembly = join(runtime,"inspection/Fields.dll");
    const before = readFileSync(assembly);
    assert.equal(before.toString("ascii",0,2),"MZ");
    for (const action of ["check","build"]) {
        const result = invoke(action,env);
        assert.equal(result.status,0,result.stdout+result.stderr);
    }
    assert.deepEqual(readFileSync(assembly),before);
    assert.deepEqual(readFileSync(env.CALLS,"utf8").trim().split("\n"),["msbuild","msbuild","exec","msbuild","exec"]);
});
