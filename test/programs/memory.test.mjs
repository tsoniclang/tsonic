import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import { application } from "../support/project.mjs";

function client(name, source) {
    const folder = mkdtempSync(join(tmpdir(),"tsonic storage "));
    mkdirSync(join(folder,"src"));
    application(folder);
    const provider = join(folder,"node_modules/@tsonic",name);
    const common = join(process.env.TSONIC_LIBRARIES ?? resolve("../libs"),name);
    mkdirSync(join(provider,"src"),{recursive:true});
    for (const file of ["index.ts","index.rules.json"])
        copyFileSync(join(common,"src",file),join(provider,"src",file));
    for (const file of ["src/index.cs",name + ".csproj"])
        copyFileSync(join("providers",name,file),join(provider,file));
    copyFileSync(join(common,"package.json"),join(provider,"package.json"));
    const key = "@tsonic/" + name;
    writeFileSync(join(provider,"tsonic.json"),JSON.stringify({name:key,targets:["csharp"]}));
    writeFileSync(join(folder,"package.json"),JSON.stringify({private:true,dependencies:{[key]:"*"}}));
    writeFileSync(join(folder,"tsonic.json"),JSON.stringify({main:"src/main.ts",targets:["csharp"]}));
    writeFileSync(join(folder,"src/main.ts"),source);
    const project = join(folder,"Example.csproj");
    const reference = `<ProjectReference Include="node_modules/${key}/${name}.csproj" />`;
    writeFileSync(project,readFileSync(project,"utf8").replace("</ItemGroup>",reference + "</ItemGroup>"));
    const options = {cwd:folder,timeout:60000};
    execFileSync("dotnet",["restore","Example.csproj"],options);
    execFileSync(process.execPath,[resolve(process.env.TSONIC_CSHARP_COMMAND),"build"],options);
    execFileSync("dotnet",["run","--project","Example.csproj","--no-restore"],options);
}

test("unfilled native blocks support zero, fixed extent and partial abandonment", () => {
    client("memory",`import { unfilled, unfilledArray } from "@tsonic/memory";
function partial(): void {
    let work = unsafe(() => unfilled<uint8>(4));
    work[0] = 1;
    throw new Error("stop");
}
export function main(): void {
    let bytes = unsafe(() => unfilled<uint8>(0));
    if (bytes.count !== 0) throw new Error("empty");
    let pair = unsafe(() => unfilledArray<int32, 2>());
    pair[0] = 20;
    pair[1] = 22;
    if (pair[0] + pair[1] !== 42) throw new Error("sum");
    try { partial(); } catch (error) { if (error.message === "stop") return; }
    throw new Error("failure");
}`);
});
