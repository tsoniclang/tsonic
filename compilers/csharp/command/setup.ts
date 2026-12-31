import { targetFramework } from "../reader/packages/sdk";
import type { Providers } from "./providers";
import { isFile } from "@command/package/sources";
import { Output } from "@command/output/output";
import { arch, platform } from "node:process";
import { readdirSync } from "node:fs";
import { join as joinPath } from "node:path";

const handbook = "https://tsonic.org/handbook/csharp/build/";
const asyncLine = "<Features>$(Features);runtime-async=on</Features>";
const exclude = '<Compile Remove="node_modules/**/*.cs" />';

function create(library: boolean): string {
    const template = library ? "classlib" : "console";
    const source = library ? "Class1.cs" : "Program.cs";
    return `dotnet new ${template} -n app -o . -f ${targetFramework}\nRemove the template ${source}.
npm init -y
npm install --save-dev tsonic @tsonic/csharp
npm install @tsonic/common`;
}

function block(asynchronous: boolean, dependencies: boolean, fresh: boolean): string {
    let lines: string[] = [];
    if (asynchronous) {
        lines.push("<PropertyGroup>");
        if (fresh) {
            lines.push("  <!-- Generated code is checked at native publication. -->");
            lines.push("  <EnableTrimAnalyzer>false</EnableTrimAnalyzer>");
            lines.push("  <EnableAotAnalyzer>false</EnableAotAnalyzer>");
            lines.push("  <EnableSingleFileAnalyzer>false</EnableSingleFileAnalyzer>");
        }
        lines.push("  " + asyncLine);
        lines.push("</PropertyGroup>");
    }
    if (dependencies) {
        lines.push("<ItemGroup>\n  " + exclude + "\n</ItemGroup>");
    }
    return lines.join("\n");
}

export function setup(library: boolean): string {
    return (
        create(library) +
        "\nAdd before </Project> in app.csproj:\n" +
        block(true, true, true) +
        "\nAdd a project reference only for a provider with its own .NET project. Run dotnet restore." +
        "\nRun npx tsonic build, then dotnet build -c Release."
    );
}

export function projectsAt(folder: string): string[] {
    let projects: string[] = [];
    for (const name of readdirSync(folder)) {
        if (name.endsWith(".csproj") && isFile(joinPath(folder, name))) {
            projects.push(joinPath(folder, name));
        }
    }
    return move(projects);
}

export function projectPath(folder: string, library: boolean): string {
    const projects = projectsAt(folder);
    if (projects.len() === 0) {
        throw new Error("Set up the .NET project.\n" + setup(library) + "\n" + handbook);
    }
    if (projects.len() !== 1) {
        throw new Error("Keep one .csproj at the package root. " + handbook);
    }
    return projects[0];
}

export function projectCode(message: string): string {
    return message.contains("Expected SDK") ? "CSHARP_VERSION" : "CSHARP_PROJECT";
}

export function projectIssue(message: string): string {
    if (message.contains(handbook)) {
        return message;
    }
    const host =
        projectCode(message) === "CSHARP_VERSION"
            ? " Host " + platform() + "-" + arch() + ". Select .NET 11 on linux-x64 or darwin-arm64."
            : "";
    const repair =
        message === "Missing TargetFramework"
            ? "\nSet <TargetFramework>" +
              targetFramework +
              "</TargetFramework> in PropertyGroup.\n" +
              block(true, true, false)
            : "";
    return message + host + repair + "\n" + handbook;
}

export function projectReady(
    folder: string,
    library: boolean,
    providers: mut<Providers>,
    output: mut<Output>,
): string | null {
    let path = "";
    try {
        path = projectPath(folder, library);
        providers.select(path);
        output.uses(path);
    } catch (error) {
        output.refuse(projectCode(error.message), (path.isEmpty() ? "" : path + " ") + projectIssue(error.message));
        return null;
    }
    const sdk = providers.sdk;
    if (sdk === null) {
        throw new Error("Missing SDK evaluation");
    }
    const repair = block(!sdk.asynchronous, !sdk.dependency.isEmpty(), false);
    if (repair.isEmpty()) {
        return path;
    }
    const detail = sdk.dependency.isEmpty() ? "" : " Compile includes " + sdk.dependency + ".";
    output.refuse(
        "CSHARP_PROJECT",
        path +
            " has missing or overridden settings." +
            detail +
            "\nSet these values after the last override.\n" +
            repair +
            "\n" +
            handbook,
    );
    return null;
}
