import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

export function run(files, source) {
    const cwd = mkdtempSync(join(tmpdir(), "csharp runtime "));
    for (const name of files) copyFileSync("src/runtime/" + name, join(cwd, basename(name)));
    writeFileSync(join(cwd, "Probe.cs"), source);
    writeFileSync(join(cwd, "Probe.csproj"), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
    <OutputType>Exe</OutputType>
  </PropertyGroup>
</Project>
`);
    execFileSync("dotnet", ["run", "--project", "Probe.csproj"], { cwd, timeout: 60000, encoding: "utf8" });
}

export const tasks = ["Fault.cs", "collections/Items.cs", "sharing/Uncaught.cs",
    ...["Background", "Closed", "Events", "Loop", "Native", "Outcome", "Task", "Wait"].map(name => "async/" + name + ".cs")];
