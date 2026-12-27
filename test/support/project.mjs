import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function application(cwd) {
    writeFileSync(join(cwd, "Example.csproj"), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <OutputType>Exe</OutputType>
    <Nullable>enable</Nullable>
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
    <Features>$(Features);runtime-async=on</Features>
  </PropertyGroup>
  <ItemGroup>
    <Compile Remove="node_modules/**/*.cs" />
  </ItemGroup>
</Project>
`);
}

// Source methods and common helpers are partial declarations of M0.
export function moduleSource(cwd) {
    const out = join(cwd,"out/csharp");
    const {files} = JSON.parse(readFileSync(join(out,"manifest.json"),"utf8"));
    if (!files.includes("generated/M0.cs")) throw new Error("Missing common module");
    return files.filter(path => /^generated\/(?:M0|M_[a-f0-9]+|Module\d+)(?:_\d+)?\.cs$/.test(path))
        .map(path => readFileSync(join(out,path),"utf8")).join("\n");
}
