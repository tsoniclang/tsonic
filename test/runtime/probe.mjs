import { execFileSync } from "node:child_process";
import { readFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

export function run(files, source, replacements = {}) {
    const cwd = mkdtempSync(join(tmpdir(), "csharp runtime "));
    for (const name of files) {
        let text = readFileSync("src/runtime/" + name, "utf8");
        if (Object.hasOwn(replacements, name)) {
            const [from, to] = replacements[name];
            if (text.split(from).length !== 2) throw new Error("Expected one probe replacement in " + name);
            text = text.replace(from, to);
        }
        writeFileSync(join(cwd, basename(name)), text);
    }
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
