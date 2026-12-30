// The four platforms: what a project needs beside Tsonic, how it is built after the command, and how it starts.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { checked } from "./process.mjs";
import { root } from "./packages.mjs";

const pixiMojo = ".pixi/envs/default/bin/mojo";

// The words of the line for the platform that the command printed after `build`. It quotes them for a shell.
function printed(output, start) {
    const line = output.split("\n").find(line => line.startsWith(start));
    return line?.match(/(?:'[^']*'|[^\s'])+/g).map(word => word.replaceAll("'", ""));
}

async function dotnetProject(folder) {
    writeFileSync(
        join(folder, "app.csproj"),
        `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <OutputType>Exe</OutputType>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <EnableTrimAnalyzer>false</EnableTrimAnalyzer>
    <EnableAotAnalyzer>false</EnableAotAnalyzer>
    <EnableSingleFileAnalyzer>false</EnableSingleFileAnalyzer>
    <Features>$(Features);runtime-async=on</Features>
  </PropertyGroup>
  <ItemGroup>
    <Compile Remove="node_modules/**/*.cs" />
  </ItemGroup>
</Project>
`,
    );
    const restore = ["dotnet", "restore", "--nologo", "-v:q", "-p:NuGetAudit=false", "--source", folder];
    await checked(folder, restore, { minutes: 3 });
}

async function cargoProject(folder, output) {
    const runtime = "node_modules/@tsonic/rust/runtime",
        platform = "node_modules/@tsonic/platform-rust";
    mkdirSync(join(folder, runtime), { recursive: true });
    cpSync(join(root, "compilers/rust/runtime"), join(folder, runtime), {
        recursive: true,
        filter: path => basename(path) !== "target",
    });
    // Both crates stand beside each other in node_modules.
    const manifest = join(folder, platform, "Cargo.toml");
    writeFileSync(manifest, readFileSync(manifest, "utf8").replace(`"${runtime}"`, '"../rust/runtime"'));
    writeFileSync(
        join(folder, "Cargo.toml"),
        `[package]
name = "app"
version = "0.1.0"
edition = "2024"

[dependencies]
tsonic_runtime = { path = "${runtime}" }
platform_rust = { path = "${platform}" }
libc = "0.2"

[[bin]]
name = "app"
path = ${JSON.stringify(output + "/main.rs")}

[profile.release]
panic = "abort"
`,
    );
    await checked(folder, ["cargo", "generate-lockfile", "--offline"], { minutes: 3 });
}

async function pixiProject(folder, _, libraries) {
    const { environment } = await import(join(root, "compilers/mojo/test/support/environment.mjs"));
    const rows = libraries
        .filter(({ source }) => existsSync(join(source, "pixi.toml")))
        .map(({ name, version, source }) => ({ name, version, tsonic: source, fixture: true }));
    environment(folder, rows, { common: true });
}

// `setup` writes the files of the platform. `build` gives the command after a Tsonic build with this output, or null
// without one. `start` gives the words that start the program. `shell` translates a line of a page, except for npx.
export const targets = {
    js: {
        command: "TSONIC_JS",
        wrapper: "@tsonic/javascript",
        lanes: 8,
        setup: () => {},
        build: () => null,
        start: output => printed(output, "node ")?.with(0, process.execPath),
        shell: line => (line.startsWith("node ") ? [process.execPath, ...line.split(" ").slice(1)] : null),
    },
    mojo: {
        command: "TSONIC_MOJO_COMMAND",
        wrapper: "@tsonic/mojo",
        lanes: 6,
        setup: pixiProject,
        build(output) {
            const [, , ...words] = printed(output, "mojo build ") ?? [];
            const library = ".pixi/envs/default/lib/mojo";
            return words.length ? [pixiMojo, "build", "-I", library, "-O1", ...words] : null;
        },
        start: () => ["./app"],
        shell(line) {
            if (line === "./app") {
                return ["./app"];
            }
            return line.startsWith("pixi run mojo build ") ? this.build(line.slice("pixi run ".length)) : null;
        },
    },
    csharp: {
        command: "TSONIC_CSHARP_COMMAND",
        wrapper: "@tsonic/csharp",
        lanes: 6,
        setup: dotnetProject,
        build(output) {
            const words = printed(output, "dotnet build ");
            return words ? [...words, "--no-restore", "-v:q", "-m:1", "-nodeReuse:false"] : null;
        },
        start: () => ["dotnet", "bin/Release/net11.0/app.dll"],
        shell: () => null,
    },
    rust: {
        command: "TSONIC_RUST_COMMAND",
        wrapper: "@tsonic/rust",
        lanes: 6,
        setup: cargoProject,
        build: () => ["cargo", "build", "--release", "--locked", "--offline"],
        start: () => ["target/release/app"],
        shell: () => null,
    },
};
