// Prepare a runtime component with the same compiler and catalog as the command.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import { execFileSync } from "node:child_process";
import { generatedHeader } from "../src/project/files.ts";
import { installWrapper } from "./target.mjs";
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

export async function sourceProject(folder, provider) {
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
    const dependencies = await installWrapper(folder, provider);
    await writeFile(join(folder,"package.json"), JSON.stringify({name:"@tsonic/csharp-reader",private:true,dependencies}));
    await writeFile(join(folder,"tsonic.json"), JSON.stringify({
        autoImport:["lang:defaults","lang:classes","lang:capabilities","lang:text"],
        targets:{csharp:{exports:{"src/check.ts":["validate"]}}}
    }));
    await writeFile(join(folder,"Reader.csproj"), `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <Nullable>enable</Nullable>
    <Features>$(Features);runtime-async=on</Features>
  </PropertyGroup>
  <ItemGroup><Compile Remove="node_modules/**/*.cs" /></ItemGroup>
</Project>
`);
}

function bridge(owner) {
    return `namespace Tsonic.Runtime;
internal partial struct Pattern
{
    internal static Pattern Create(Text source, uint site) => Create(source, default, site);
    internal static Pattern Create(Text source, Text flags, uint site)
    {
        var spelling = Text.Export(source);
        var options = Text.Export(flags);
        var reason = global::${owner}.validate(spelling, options);
        if (reason.Length != 0) throw Fault.At(site, reason);
        return new Pattern(spelling, options.Contains('i'), options.Contains('m'), options.Contains('s'));
    }
}
`;
}

// Keep the compiler's module and layout ordinals local to the embedded library.
export function embed(file, code, owner) {
    const root = "namespace Tsonic.Generated;";
    const nested = "namespace Tsonic.Generated.PatternReader;";
    if (file === "generated/Exports.cs") {
        const space = owner.slice(0,owner.lastIndexOf("."));
        const name = owner.slice(space.length + 1);
        const header = generatedHeader + `using Encoded_Program = global::Tsonic.Generated;\nnamespace ${space} {\npublic static class @${name}\n`;
        const calls = "\nnamespace Tsonic.Generated {\n";
        if (!code.startsWith(header) || !code.includes(calls)) throw new Error("Unknown reader exports");
        return generatedHeader + "using Encoded_Program = global::Tsonic.Generated.PatternReader;\n" +
            `namespace ${space.replace("Tsonic.Exports.", "Tsonic.Generated.PatternReader.Exports.")} {\n` +
            `internal static class @${name}\n` + code.slice(header.length).replace(calls,"\nnamespace Tsonic.Generated.PatternReader {\n");
    }
    if (file === "generated/UnionLoans.cs" || /^generated\/Sites(?:_\d+)?\.cs$/.test(file)) {
        const scope = "namespace Tsonic.Runtime;";
        if (!code.startsWith(generatedHeader + scope + "\n")) throw new Error("Unknown reader runtime part " + file);
        if (file === "generated/UnionLoans.cs")
            return code.replace(/^(    internal static UnionLoan From\(Loan<global::Tsonic\.Generated\.)/gm, "$1PatternReader.");
        return generatedHeader + nested + "\nusing global::Tsonic.Runtime;\n" + code.slice(generatedHeader.length + scope.length + 1);
    }
    const header = generatedHeader + root + "\n";
    if (!code.startsWith(header)) throw new Error("Unknown generated reader file " + file);
    // The reader sources are not part of the consuming project.
    return generatedHeader + nested + "\n" + code.slice(header.length).replace(/global::Tsonic\.Runtime\.M0\.SiteBase/g,"M0.SiteBase").replace(/^[ \t]*#line [^\n]*$/gm, "");
}

// A namespace description is part of the framework only when all its
// assemblies come from the reference pack of this SDK.
export function verifyReader(manifest) {
    const pack = "pack/Microsoft.NETCore.App.Ref/11.0.0";
    if (manifest.host !== null || manifest.profile !== "net11.0" ||
        manifest.packages.some(row => !row.id.startsWith("net11.0/")) ||
        (manifest.packages.length !== 0 && manifest.references.length === 0) ||
        manifest.references.some(row => row.origin !== pack || row.role !== "compile") ||
        manifest.exports.length !== 1 ||
        !/^Tsonic\.Exports\.Package(?:_\d+)+\.Check$/.test(manifest.exports[0].type) ||
        manifest.exports[0].method !== "validate" || manifest.exports[0].name !== "validate" || manifest.exports[0].waits)
        throw new Error("Expected one synchronous, self-contained pattern reader");
}

export async function prepareReader(command, folder, runtime, provider) {
    await sourceProject(folder, provider);
    execFileSync("dotnet", ["restore","Reader.csproj","--disable-build-servers"], {cwd:folder,stdio:"inherit"});
    const [bin,...args] = command;
    execFileSync(bin,[...args,"build"],{cwd:folder,stdio:"inherit"});
    const out = join(folder,"out/csharp");
    const manifest = JSON.parse(await readFile(join(out,"manifest.json"),"utf8"));
    verifyReader(manifest);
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
            await writeFile(join(dest,base),embed(file,await readFile(join(out,file),"utf8"),manifest.exports[0].type));
            names.push("reader/" + base);
        }
    }
    await writeFile(join(dest,"files.txt"),names.join("\n") + "\n");
}
