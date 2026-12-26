import { targetFramework } from "../libraries/packages/sdk";
import type { Providers } from "./providers";
import { isFile } from "@command/package/sources";
import { Output } from "@command/output/output";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const handbook = "https://tsonic.org/handbook/csharp/build/";
const unsafeLine = "<AllowUnsafeBlocks>true</AllowUnsafeBlocks>";
const asyncLine = "<Features>$(Features);runtime-async=on</Features>";
const exclude = '<Compile Remove="node_modules/**/*.cs" />';

function create(library: boolean): string {
    const template = library ? "classlib" : "console";
    const source = library ? "Class1.cs" : "Program.cs";
    return `dotnet new ${template} -n app -o . -f ${targetFramework}\nRemove the template ${source}.`;
}

function block(unsafeCode: boolean, asynchronous: boolean, dependencies: boolean, fresh: boolean): string {
    let lines: string[] = [];
    if (unsafeCode || asynchronous) {
        lines.add("<PropertyGroup>");
        if (fresh) {
            lines.add("  <!-- Generated code is checked at native publication. -->");
            lines.add("  <EnableTrimAnalyzer>false</EnableTrimAnalyzer>");
            lines.add("  <EnableAotAnalyzer>false</EnableAotAnalyzer>");
            lines.add("  <EnableSingleFileAnalyzer>false</EnableSingleFileAnalyzer>");
        }
        if (unsafeCode) lines.add("  " + unsafeLine);
        if (asynchronous) lines.add("  " + asyncLine);
        lines.add("</PropertyGroup>");
    }
    if (dependencies) lines.add("<ItemGroup>\n  " + exclude + "\n</ItemGroup>");
    return lines.join("\n");
}

export function setup(library: boolean): string {
    return create(library) + "\nAdd before </Project> in app.csproj:\n" + block(true, true, true, true)
        + "\nFor each native library add its project reference before restoring. Run dotnet restore."
        + "\nRun npx tsonic build, then dotnet build -c Release.";
}

// Diagnose absent setup in a conventional SDK template. The SDK evaluates imports and conditions.
function missing(text: string): string {
    let parts: string[] = [];
    let comment = false;
    for (const segment of text.split("<!--")) {
        if (!comment) parts.add(segment);
        else {
            const chunks = segment.split("-->");
            if (chunks.count > 1) parts.add(chunks[1]);
        }
        comment = true;
    }
    const clean = parts.join("").split(" ").join("").split("\n").join("").split("\r").join("").split("\t").join("");
    if (clean.contains("<Import") || clean.contains("Condition=")) return "";
    const explicit = clean.contains("<EnableDefaultCompileItems>false</EnableDefaultCompileItems>");
    return block(!clean.contains("<AllowUnsafeBlocks>true</AllowUnsafeBlocks>"), !clean.contains("runtime-async=on"),
        !explicit && !clean.contains("node_modules/") && !clean.contains("node_modules\\"), false);
}

export function projectsAt(folder: string): string[] {
    let projects: string[] = [];
    for (const name of readdirSync(folder)) {
        if (name.endsWith(".csproj") && isFile(join(folder, name))) projects.add(join(folder, name));
    }
    return move(projects);
}

export function projectReady(folder: string, library: boolean, providers: mut<Providers>, output: mut<Output>): boolean {
    const projects = projectsAt(folder);
    if (projects.count === 0) {
        output.refuse("CSHARP_PROJECT", "Set up the .NET project.\n" + setup(library) + "\n" + handbook);
        return false;
    }
    if (projects.count !== 1) {
        output.refuse("CSHARP_PROJECT", "Keep one .csproj at the package root. " + handbook);
        return false;
    }
    const path = projects[0];
    output.uses(path);
    const text = string.fromBytes(readFileSync(path));
    if (text === null) {
        output.refuse("CSHARP_PROJECT", "Save " + projects[0] + " as UTF-8. " + handbook);
        return false;
    }
    const custom = isFile(join(folder, "Directory.Build.props")) || isFile(join(folder, "Directory.Build.targets"));
    const lines = custom ? "" : missing(text);
    if (!lines.isEmpty) {
        output.refuse("CSHARP_PROJECT", "Add before </Project> in " + path + ":\n" + lines + "\n" + handbook);
        return false;
    }
    try { providers.validate(path); }
    catch (error) {
        output.refuse(error.message.contains("Expected SDK") ? "CSHARP_VERSION" : "CSHARP_PROJECT", error.message);
        return false;
    }
    return true;
}
