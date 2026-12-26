// Prepare a runtime component with the same compiler and catalog as the command.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import { execFileSync } from "node:child_process";
import { commandPackage } from "./command-package.mjs";

const entry = `import { readFlags } from "./frontend/patterns/flags";
import { readPattern } from "./frontend/patterns/reader";
import { PatternMistake } from "./frontend/patterns/pattern";

export function validate(source: string, flags: string): string {
    const mistake = readPattern(source);
    if (mistake !== null) return mistake.reason;
    const result = readFlags(flags);
    if (is<PatternMistake>(result)) return result.reason;
    return "";
}
`;

async function sourceProject(folder) {
    const { sources } = await commandPackage(true);
    sources.set("check.ts", entry);
    const pending = new Set(["check.ts"]);
    for (const path of pending) {
        const source = sources.get(path);
        if (typeof source !== "string") throw new Error("Missing reader dependency " + path);
        for (const [, name] of source.matchAll(/ from "(\.[^"]+)";$/gm)) {
            const dep = posix.join(posix.dirname(path), name.replace(/\.js$/, "") + ".ts");
            if (!dep.startsWith("frontend/")) throw new Error("Reader depends on " + dep);
            pending.add(dep);
        }
        const file = join(folder, "src", path);
        await mkdir(dirname(file), {recursive:true});
        await writeFile(file, source);
    }
    await writeFile(join(folder,"package.json"), JSON.stringify({name:"@tsonic/csharp-reader",private:true}));
    await writeFile(join(folder,"tsonic.json"), JSON.stringify({
        targets:{csharp:{exports:{"src/check.ts":["validate"]}}}
    }));
    await writeFile(join(folder,"Reader.csproj"), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <Nullable>enable</Nullable>
    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>
    <Features>$(Features);runtime-async=on</Features>
  </PropertyGroup>
  <ItemGroup><Compile Remove="node_modules/**/*.cs" /></ItemGroup>
</Project>
`);
}

function bridge(owner) {
    return `namespace Tsonic.Generated;
internal partial struct Pattern
{
    internal static Pattern Create(Text source, Text flags = default)
    {
        var spelling = Text.Export(source);
        var options = Text.Export(flags);
        var reason = global::${owner}.validate(spelling, options);
        if (reason.Length != 0) throw new Fault(reason);
        return new Pattern(spelling, options.Contains('i'), options.Contains('m'), options.Contains('s'));
    }
}
`;
}

// Keep the compiler's module and layout ordinals local to the embedded library.
function embed(file, code) {
    // The reader sources are not part of the consuming project.
    code = code.replace(/^[ \t]*#line [^\n]*$/gm, "");
    if (file === "generated/Exports.cs") {
        const header = "using global::Tsonic.Generated;";
        if (!code.includes(header) || !code.includes("public static class ")) throw new Error("Unknown reader exports");
        return code.replace(header,header + "\nusing global::Tsonic.Generated.PatternReader;")
            .replaceAll("public static class ", "internal static class ")
            .replace("namespace Tsonic.Exports.", "namespace Tsonic.Generated.PatternReader.Exports.");
    }
    const header = "namespace Tsonic.Generated;";
    if (!code.startsWith(header)) throw new Error("Unknown generated reader file " + file);
    return "namespace Tsonic.Generated.PatternReader;" + code.slice(header.length);
}

export async function prepareReader(command, folder, runtime) {
    await sourceProject(folder);
    const [bin,...args] = command;
    execFileSync(bin,[...args,"build"],{cwd:folder,stdio:"inherit"});
    const out = join(folder,"out/csharp");
    const manifest = JSON.parse(await readFile(join(out,"manifest.json"),"utf8"));
    if (manifest.host || manifest.packages.length || manifest.exports.length !== 1 ||
        manifest.exports[0].name !== "validate" || manifest.exports[0].waits)
        throw new Error("Expected one synchronous, self-contained pattern reader");
    const dest = join(runtime,"reader");
    await mkdir(dest,{recursive:true});
    const names = ["reader/Bridge.cs"];
    const owner = manifest.exports[0].type.replace(/^Tsonic\.Exports\./,"Tsonic.Generated.PatternReader.Exports.");
    await writeFile(join(dest,"Bridge.cs"),bridge(owner));
    for (const file of manifest.files) {
        if (file === "generated/Messages.cs") continue;
        if (file.startsWith("runtime/")) {
            if (/^runtime\/(patterns|reader)\//.test(file)) throw new Error("Recursive reader dependency");
            names.push(file.slice(8));
        } else {
            const base = posix.basename(file);
            await writeFile(join(dest,base),embed(file,await readFile(join(out,file),"utf8")));
            names.push("reader/" + base);
        }
    }
    await writeFile(join(dest,"files.txt"),names.join("\n") + "\n");
}
