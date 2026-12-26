import { NewFile } from "@command/target";

const project = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <OutputType>Library</OutputType>
    <Nullable>enable</Nullable>
    <EnableDefaultCompileItems>false</EnableDefaultCompileItems>
  </PropertyGroup>
  <ItemGroup>
    <Compile Include="src/**/*.cs" Exclude="**/bin/**;**/obj/**;**/node_modules/**;**/out/**" />
  </ItemGroup>
</Project>
`;

const editor = `{
    "compilerOptions": {
        "module": "nodenext",
        "moduleSuffixes": [".csharp", ""],
        "allowImportingTsExtensions": true,
        "noEmit": true
    },
    "include": ["src"]
}
`;

export function created(): NewFile[] {
    let files: NewFile[] = [];
    files.add(new NewFile("app.csproj", project));
    files.add(new NewFile("tsconfig.csharp.json", editor));
    return move(files);
}
