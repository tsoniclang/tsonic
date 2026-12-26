// Assemble a fresh source project for a C# generation. No SDK invocation.
import { copyFile, mkdir, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { commandPackage, root } from "./command-package.mjs";

const project = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <OutputType>Exe</OutputType>
    <Nullable>enable</Nullable>
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
    <Features>$(Features);runtime-async=on</Features>
    <!-- Native publication checks the IL of the generated compiler. -->
    <EnableTrimAnalyzer>false</EnableTrimAnalyzer>
    <EnableAotAnalyzer>false</EnableAotAnalyzer>
    <EnableSingleFileAnalyzer>false</EnableSingleFileAnalyzer>
    <PublishAot>true</PublishAot>
    <RuntimeIdentifier>$(NETCoreSdkRuntimeIdentifier)</RuntimeIdentifier>
    <SelfContained>true</SelfContained>
    <AssemblyName>tsonic-csharp</AssemblyName>
  </PropertyGroup>
  <ItemGroup>
    <Compile Remove="node_modules/**/*.cs" />
    <ProjectReference Include="node_modules/@tsonic/node-csharp/node-csharp.csproj" />
  </ItemGroup>
</Project>
`;

export async function assemble(folder, provider) {
    const info = JSON.parse(await readFile(join(provider,"package.json"),"utf8"));
    if (info.name !== "@tsonic/node-csharp") throw new Error("Expected @tsonic/node-csharp");
    const { sources } = await commandPackage(true);
    await mkdir(folder);
    for (const [name,bytes] of sources) {
        const file = join(folder,"src",name);
        await mkdir(dirname(file),{recursive:true});
        await writeFile(file,bytes,{flag:"wx"});
    }
    await mkdir(join(folder,"node_modules/@tsonic"),{recursive:true});
    await symlink(provider,join(folder,"node_modules",info.name),"dir");
    await writeFile(join(folder,"package.json"),JSON.stringify({
        private:true, name:"@tsonic/csharp-command", dependencies:{[info.name]:info.version}
    }));
    await writeFile(join(folder,"tsonic.json"),JSON.stringify({
        main:"src/backend/command/main.ts", targets:["csharp"]
    }));
    await writeFile(join(folder,"Command.csproj"),project);
}

export async function runtimeSources(folder) {
    const path = join(root,"src/runtime");
    for (const name of (await readdir(path,{recursive:true})).sort()) {
        if (!name.endsWith(".cs")) continue;
        const target = join(folder,name);
        await mkdir(dirname(target),{recursive:true});
        await copyFile(join(path,name),target);
    }
}
