import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { installExecutor } from "./executor.mjs";
import { inspectOutput } from "../architecture/managed.mjs";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "./temporary.mjs";
import { join, resolve } from "node:path";

export function application(cwd, { restore = true } = {}) {
    installExecutor(cwd);
    sdkProject(cwd);
    if (restore) {
        execFileSync("dotnet", ["restore", "Example.csproj", "--disable-build-servers", "-m:1"], {
            cwd,
            timeout: 60000,
        });
    }
}

// Use the build argument from the command only for projects that produced targets.
export function sdkTargets(cwd) {
    const file = join(cwd, "out/csharp/Tsonic.targets");
    return existsSync(file) ? ["-p:CustomAfterMicrosoftCommonTargets=" + file] : [];
}

export function sdkProject(cwd) {
    writeFileSync(
        join(cwd, "Example.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <OutputType>Exe</OutputType>
    <Nullable>enable</Nullable>
    <Features>$(Features);runtime-async=on</Features>
  </PropertyGroup>
  <ItemGroup>
    <Compile Remove="node_modules/**/*.cs" />
  </ItemGroup>
</Project>
`,
    );
}

// Default output is the source the SDK compiles.
export function moduleSource(cwd, expectedSymbol) {
    const code = markedSource(cwd, expectedSymbol);
    assert.doesNotMatch(code, /^\s*#line\b/m);
    return code;
}

// Include module-local types and the target helpers referenced by methods.
export function moduleFile(path) {
    return (
        /^generated\/(?:[^/]+\/)+[^/]+\.cs$/.test(path) ||
        path === "generated/CompilerServices.cs" ||
        path === "generated/Layouts.cs"
    );
}

export function markedSource(cwd, expectedSymbol) {
    const out = join(cwd, "out/csharp");
    const { files } = JSON.parse(readFileSync(join(out, "manifest.json"), "utf8"));
    for (const file of files) {
        if (file.startsWith("generated/") && file.endsWith(".cs")) {
            inspectOutput(file, readFileSync(join(out, file), "utf8"), expectedSymbol);
        }
    }
    const modules = files.filter(moduleFile);
    if (modules.length === 0) {
        throw new Error("Missing module source");
    }
    return modules.map(path => readFileSync(join(out, path), "utf8")).join("\n");
}

function stage(folder, name, common) {
    const provider = join(folder, "node_modules/@tsonic", name);
    mkdirSync(provider, { recursive: true });
    cpSync(join(common, "src"), join(provider, "src"), { recursive: true });
    if (existsSync(join(common, "runtimes"))) {
        cpSync(join(common, "runtimes"), join(provider, "runtimes"), { recursive: true });
    }
    for (const file of ["package.json", "tsonic.json"]) {
        copyFileSync(join(common, file), join(provider, file));
    }
    const key = "@tsonic/" + name;
    assert.equal(JSON.parse(readFileSync(join(provider, "package.json"), "utf8")).name, key);
    return key;
}

export function providerProject(source, providers) {
    const folder = temporaryDirectory("tsonic providers ");
    mkdirSync(join(folder, "src"));
    writeFileSync(join(folder, "src/main.ts"), source);
    installProviders(folder, providers);
    return folder;
}

export function installProviders(folder, providers) {
    application(folder);
    const keys = providers.map(([name, common]) => stage(folder, name, common));
    const file = join(folder, "package.json");
    const manifest = JSON.parse(readFileSync(file, "utf8"));
    manifest.dependencies = { ...manifest.dependencies, ...Object.fromEntries(keys.map(key => [key, "*"])) };
    writeFileSync(file, JSON.stringify(manifest));
    writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
}

export function project(settings, options) {
    const cwd = temporaryDirectory("csharp metadata ");
    application(cwd, options);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify(settings));
    return cwd;
}

export function build(cwd, source, expected = 0) {
    writeFileSync(join(cwd, "src/main.ts"), source);
    const command = resolve(process.env.TSONIC_CSHARP_COMMAND);
    const result = spawnSync(process.execPath, [command, "build"], { cwd, timeout: 60000, encoding: "utf8" });
    if (result.error) {
        throw result.error;
    }
    const report = result.stdout + result.stderr;
    assert.equal(result.status, expected, report);
    return report;
}
