import { CSharpFile } from "./files.js";

export function sdkProject(sources: CSharpFile[]): CSharpFile {
    let items: string[] = [];
    for (const source of sources) items.add(`    <Compile Include="${source.path}" />`);
    return new CSharpFile("Tsonic.Program.csproj", `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <OutputType>Exe</OutputType>
    <AssemblyName>Tsonic.Program</AssemblyName>
    <RuntimeIdentifier>$(NETCoreSdkRuntimeIdentifier)</RuntimeIdentifier>
    <PublishAot>true</PublishAot>
    <Nullable>enable</Nullable>
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
    <EnableDefaultCompileItems>false</EnableDefaultCompileItems>
  </PropertyGroup>
  <ItemGroup>
${items.join("\n")}
  </ItemGroup>
</Project>
`);
}
