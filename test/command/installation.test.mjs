import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, constants, mkdirSync, readFileSync, realpathSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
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

test("the manifest records the portable compile image and the runtime image deployed by the SDK", () => {
    const cwd = mkdtempSync(join(tmpdir(),"csharp runtime graph "));
    const feed = join(cwd,"node_modules");
    const env = {...process.env,NUGET_PACKAGES:join(cwd,"cache")};
    const run = (command,args) => execFileSync(command,args,{cwd,env,timeout:60000,encoding:"utf8"});
    const hash = file => createHash("sha256").update(readFileSync(join(cwd,file))).digest("hex");
    const rid = "linux-x64";
    const runtime = "node_modules/runtime/bin/Release/net11.0/Probe.dll";
    for (const image of ["runtime","portable"]) {
        const folder = join(feed,image);
        mkdirSync(folder,{recursive:true});
        const project = join(folder,"Probe.csproj");
        const pack = image === "portable";
        writeFileSync(join(folder,"Api.cs"),`namespace Probe; public static class Tools { public static int Read() => ${pack ? 1 : 2}; }`);
        writeFileSync(project,`<Project Sdk="Microsoft.NET.Sdk">
<PropertyGroup><TargetFramework>net11.0</TargetFramework><Features>updated-memory-safety-rules</Features></PropertyGroup>
${pack ? `<ItemGroup><None Include="../../${runtime}" Pack="true" PackagePath="runtimes/${rid}/lib/net11.0/"/></ItemGroup>` : ""}
</Project>`);
        run("dotnet",[pack ? "pack" : "build",project,"-c","Release","--source",feed,...(pack ? ["-o",feed] : [])]);
    }
    application(cwd);
    const file = join(cwd,"Example.csproj");
    writeFileSync(file,readFileSync(file,"utf8").replace("</PropertyGroup>",
        `<RuntimeIdentifier>${rid}</RuntimeIdentifier><SelfContained>false</SelfContained><UseAppHost>false</UseAppHost></PropertyGroup>`)
        .replace("</ItemGroup>",'<PackageReference Include="Probe" Version="1.0.0"/></ItemGroup>'));
    mkdirSync(join(cwd,"src"));
    writeFileSync(join(cwd,"tsonic.json"),JSON.stringify({main:"src/main.ts",targets:["csharp"]}));
    writeFileSync(join(cwd,"src/main.ts"),`import { Tools } from "Probe";
export function main(): void { if (Tools.Read() !== 2) throw new Error("portable"); }`);
    run("dotnet",["restore",file,"--source",feed]);
    run(process.execPath,[resolve(process.env.TSONIC_CSHARP_COMMAND),"build"]);
    run("dotnet",["build",file,"-c","Release","--no-restore"]);
    const {references,runtimeId} = JSON.parse(readFileSync(join(cwd,"out/csharp/manifest.json"),"utf8"));
    const compile = hash("node_modules/portable/bin/Release/net11.0/Probe.dll");
    const deployed = hash(`bin/Release/net11.0/${rid}/Probe.dll`);
    assert.equal(runtimeId,rid);
    assert.equal(deployed,hash(runtime));
    assert.notEqual(compile,deployed);
    assert.deepEqual(references.filter(row => row.origin === "package/Probe/1.0.0").map(row => [row.role,row.digest]),
        [["compile",compile],["runtime",deployed]]);
});

test("closed task links distinguish creation, validation on delivery and owner disposal", () => {
    const cwd = mkdtempSync(join(tmpdir(),"csharp phases "));
    application(cwd);
    mkdirSync(join(cwd,"src"));
    writeFileSync(join(cwd,"tsonic.json"),JSON.stringify({main:"src/main.ts",targets:["csharp"]}));
    const put = (file,text) => writeFileSync(join(cwd,"src",file),text);
    const op = {thread:"program",requires:"nothing",fails:false,inputs:[]};
    function link(type,native,body,later,close) {
        put("main.ts",`import { read } from "./probe";
export async function main(): Task<void> { const result = await read(); }`);
        put("probe.ts",`export declare class Item { private constructor(); }
export declare function read(): Task<${type}>;`);
        put("probe.rules.json",JSON.stringify({
            Item:{category:"owner",release:"platform"},"Item.constructor":op,
            read:{...op,failslater:later,failsclose:close}
        }));
        put("probe.cs",`using System.Threading.Tasks;
public static class probe {
    public sealed class Item : System.IDisposable { public void Dispose() {} }
    public static Task<${native}> read() => Task.FromResult(${body});
}`);
        const result = spawnSync(process.execPath,[resolve(process.env.TSONIC_CSHARP_COMMAND),"build"],
            {cwd,timeout:60000,encoding:"utf8"});
        if (result.error) throw result.error;
        return result;
    }
    for (const [type,native,body,edge] of [
        ["string","string",'"hello"',"failslater"],
        ["int32[2]","int[]","new int[]{1,2}","failslater"],
        ["Item","Item","new Item()","failsclose"]
    ]) {
        const bad = link(type,native,body,edge === "failsclose",edge === "failslater");
        assert.equal(bad.status,1,bad.stderr);
        assert.match(bad.stdout + bad.stderr,new RegExp("main.ts.*CSHARP_LINK.*read.*" + edge));
    }
    const ok = link("int32","int","42",false,false);
    assert.equal(ok.status,0,ok.stderr);
    const out = join(cwd,"out/csharp");
    const files = JSON.parse(readFileSync(join(out,"manifest.json"),"utf8")).files;
    const code = files.filter(path=>path.startsWith("generated/")).map(file=>readFileSync(join(out,file),"utf8")).join("\n");
    assert.match(code,/\.Import\(.*read\(\), static x => x, false\)/);
    execFileSync("dotnet",["run","--project","Example.csproj","-c","Release"],{cwd,timeout:60000});
});

test("ending a completed native task catches the already adopted owner's disposal failure", () => {
    const cwd = mkdtempSync(join(tmpdir(),"csharp adopted owner "));
    application(cwd);
    mkdirSync(join(cwd,"src"));
    writeFileSync(join(cwd,"tsonic.json"),JSON.stringify({main:"src/main.ts",targets:["csharp"]}));
    writeFileSync(join(cwd,"src/main.ts"),`import { read } from "./probe";
export function main(): void {
    try { const work = read(); }
    catch (e) { if (e.message === "owner") return; }
    throw new Error("missing owner error");
}`);
    writeFileSync(join(cwd,"src/probe.ts"),`export declare class Item { private constructor(); }
export declare function read(): Task<Item>;`);
    const op = {thread:"program",requires:"nothing",fails:false,inputs:[]};
    writeFileSync(join(cwd,"src/probe.rules.json"),JSON.stringify({
        Item:{category:"owner",release:"platform"},"Item.constructor":op,read:{...op,failslater:false,failsclose:true}
    }));
    writeFileSync(join(cwd,"src/probe.cs"),`using System.Threading.Tasks;
public static class probe {
    public sealed class Item : System.IDisposable {
        public void Dispose() => throw new System.InvalidOperationException("owner");
    }
    public static Task<Item> read() => Task.FromResult(new Item());
}`);
    execFileSync(process.execPath,[resolve(process.env.TSONIC_CSHARP_COMMAND),"build"],{cwd,timeout:60000});
    execFileSync("dotnet",["run","--project","Example.csproj","-c","Release"],{cwd,timeout:60000});
});
