// Assemble a generation and prepare its runtime tools outside the user's project.
import { execFileSync } from "node:child_process";
import { copyFile, mkdir, readFile, readdir, symlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { commandPackage, compilerImports, root } from "./command-package.mjs";

const project = `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <OutputType>Exe</OutputType>
    <Nullable>enable</Nullable>
    <Features>$(Features);runtime-async=on</Features>
    <!-- Native publication checks the IL of the generated compiler. -->
    <EnableTrimAnalyzer>false</EnableTrimAnalyzer>
    <EnableAotAnalyzer>false</EnableAotAnalyzer>
    <EnableSingleFileAnalyzer>false</EnableSingleFileAnalyzer>
    <PublishAot>true</PublishAot>
    <RuntimeIdentifier>$(NETCoreSdkRuntimeIdentifier)</RuntimeIdentifier>
    <SelfContained>true</SelfContained>
    <AssemblyName>tsonic-csharp</AssemblyName>
  </PropertyGroup>
  <ItemGroup>
    <Compile Remove="node_modules/**/*.cs" />
  </ItemGroup>
</Project>
`;

// A workspace provides the source packages at their repository paths. In an
// installation the same packages are siblings of the supplied Node package.
export function commandLibraries(provider) {
    const sibling = (name, path) =>
        process.env.TSONIC_WORKSPACE ? resolve(process.env.TSONIC_WORKSPACE, path) : resolve(dirname(provider), name);
    return new Map([
        ["node-native", resolve(provider)],
        [
            "globals-native",
            resolve(process.env.TSONIC_GLOBALS_NATIVE ?? sibling("globals-native", "libs/modules/js/native")),
        ],
        ["common", sibling("common", "libs/common")],
        ["platform-csharp", sibling("platform-csharp", "libs/platform/csharp")],
        ["service", resolve(process.env.TSONIC_SERVICE ?? sibling("service", "libs/service"))],
    ]);
}

async function sourceSettings(name, path) {
    try {
        return JSON.parse(await readFile(join(path, "tsonic.json"), "utf8"));
    } catch (error) {
        if (name !== "service" || error.code !== "ENOENT") {
            throw error;
        }
        throw new Error(
            "Missing generated @tsonic/service in " +
                path +
                ". Set TSONIC_SERVICE to the service directory produced by libs/service/build/build.mjs.",
            { cause: error },
        );
    }
}

async function install(folder, provider) {
    const packages = commandLibraries(provider);
    packages.set("csharp", resolve(process.env.TSONIC_CSHARP_WRAPPER ?? join(dirname(provider), "csharp")));
    const destination = join(folder, "node_modules/@tsonic");
    await mkdir(destination, { recursive: true });
    const dependencies = {};
    for (const [name, path] of packages) {
        const info = JSON.parse(await readFile(join(path, "package.json"), "utf8"));
        if (info.name !== "@tsonic/" + name || !info.version) {
            throw new Error("Expected @tsonic/" + name + " in " + path);
        }
        if (name === "csharp") {
            if (info.tsonic?.target !== "csharp") {
                throw new Error("Expected the installed @tsonic/csharp wrapper in " + path);
            }
        } else {
            const settings = await sourceSettings(name, path);
            if (!settings.targets.includes("csharp")) {
                throw new Error(info.name + " does not supply csharp");
            }
        }
        await symlink(path, join(destination, name), "dir");
        dependencies[info.name] = info.version;
    }
    return dependencies;
}

export async function assemble(folder, provider) {
    await mkdir(folder);
    const dependencies = await install(folder, provider);
    const { sources } = await commandPackage(true);
    for (const [name, bytes] of sources) {
        const file = join(folder, "src", name);
        await mkdir(dirname(file), { recursive: true });
        await writeFile(file, bytes, { flag: "wx" });
    }
    await writeFile(
        join(folder, "package.json"),
        JSON.stringify({
            private: true,
            name: "@tsonic/csharp-command",
            dependencies,
        }),
    );
    await writeFile(
        join(folder, "tsonic.json"),
        JSON.stringify({
            autoImport: compilerImports,
            main: "src/backend/command/main.ts",
            targets: ["csharp"],
        }),
    );
    await writeFile(join(folder, "Command.csproj"), project);
}

export async function runtimeSources(folder) {
    const path = join(root, "runtime");
    for (const name of (await readdir(path, { recursive: true })).sort()) {
        if (!name.endsWith(".cs")) {
            continue;
        }
        const target = join(folder, name);
        await mkdir(dirname(target), { recursive: true });
        await copyFile(join(path, name), target);
    }
    const inspection = join(folder, "inspection");
    await mkdir(inspection, { recursive: true });
    await copyFile(join(root, "reader/inspection/Fields.cs"), join(inspection, "Fields.cs"));
    await inspector(inspection);
}

// Portable IL. Roslyn and its dependencies come from the selected SDK at run time.
export async function inspectorReferences() {
    const options = { encoding: "utf8", timeout: 30000 };
    const installed = execFileSync("dotnet", ["--list-sdks"], options);
    const directory = /^11\.0\.100 \[(.+)\]$/m.exec(installed)?.[1];
    if (!directory) {
        throw Error("Preparing the C# inspector requires SDK 11.0.100.");
    }
    const roslyn = join(directory, "11.0.100", "Roslyn", "bincore");
    const pack = join(directory, "..", "packs", "Microsoft.NETCore.App.Ref", "11.0.0", "ref", "net11.0");
    const references = (await readdir(pack)).filter(file => file.endsWith(".dll")).sort();
    const compiler = ["Microsoft.CodeAnalysis.dll", "Microsoft.CodeAnalysis.CSharp.dll"];
    return { roslyn, pack, references, compiler };
}

async function inspector(folder) {
    const { roslyn, pack, references, compiler } = await inspectorReferences();
    const options = { encoding: "utf8", timeout: 30000 };
    execFileSync(
        "dotnet",
        [
            join(roslyn, "csc.dll"),
            "-nologo",
            "-noconfig",
            "-deterministic+",
            "-optimize+",
            "-out:" + join(folder, "Fields.dll"),
            ...compiler.map(file => "-r:" + join(roslyn, file)),
            ...references.map(file => "-r:" + join(pack, file)),
            join(folder, "Fields.cs"),
        ],
        options,
    );
    const kinds = execFileSync(
        "dotnet",
        [
            "exec",
            "--runtimeconfig",
            join(roslyn, "csc.runtimeconfig.json"),
            "--depsfile",
            join(roslyn, "csc.deps.json"),
            join(folder, "Fields.dll"),
            "--identifiers",
        ],
        options,
    );
    let rows = "";
    for (let i = 0; i < kinds.length; i++) {
        if (kinds[i] !== kinds[i - 1]) {
            rows += i.toString(36).padStart(4, "0") + kinds[i];
        }
    }
    const source = await readFile(join(root, "src/layout/platform.ts"), "utf8");
    const table = /^const identifierRows: string =\s*"([0-9a-z]+)";$/m.exec(source);
    if (table?.[1] !== rows) {
        throw Error("The Roslyn identifier table changed. Expected identifierRows = " + rows);
    }
}
