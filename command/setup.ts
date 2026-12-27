import { targetFramework } from "../libraries/packages/sdk";
import type { Providers } from "./providers";
import { isFile } from "@command/package/sources";
import { Output } from "@command/output/output";
import { readdirSync } from "node:fs";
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
    try { providers.select(path); }
    catch (error) {
        const version = error.message.contains("Expected SDK");
        const repair = error.message === "Missing TargetFramework" ?
            "\nSet <TargetFramework>" + targetFramework + "</TargetFramework> in PropertyGroup.\n" + block(true, true, true, false) : "";
        output.refuse(version ? "CSHARP_VERSION" : "CSHARP_PROJECT", path + " " + error.message + repair + "\n" + handbook);
        return false;
    }
    const sdk = providers.sdk;
    if (sdk === null) throw new Error("Missing SDK evaluation");
    const repair = block(!sdk.unsafeCode, !sdk.asynchronous, !sdk.dependency.isEmpty, false);
    if (repair.isEmpty) return true;
    const detail = sdk.dependency.isEmpty ? "" : " Compile includes " + sdk.dependency + ".";
    output.refuse("CSHARP_PROJECT", path + " has missing or overridden settings." + detail +
        "\nSet these values after the last override.\n" + repair + "\n" + handbook);
    return false;
}
