// Native examples share one Tsonic caller. Target build commands stay outside the compiler.
import { execFile } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

function literal(value) {
    if (typeof value === "bigint") {
        return String(value);
    }
    if (Object.is(value, -0)) {
        return "-0.0";
    }
    if (value === Infinity) {
        return "(1.0 / 0.0)";
    }
    if (value === -Infinity) {
        return "(-1.0 / 0.0)";
    }
    if (Number.isNaN(value)) {
        return "(0.0 / 0.0)";
    }
    if (value === null || ["boolean", "string", "number"].includes(typeof value)) {
        return JSON.stringify(value);
    }
    throw new Error("Expected a literal input or result");
}

function different(value, wanted) {
    if (wanted === null) {
        return value + " !== null";
    }
    const absent = value + " === null || ";
    if (Number.isNaN(wanted)) {
        return absent + value + " === " + value;
    }
    const test = absent + value + " !== " + literal(wanted);
    if (wanted !== 0) {
        return test;
    }
    // Equality alone cannot distinguish the two floating zeros.
    const zero = Object.is(wanted, -0) ? "-0" : "0";
    return test + " || `${" + value + "}` !== " + JSON.stringify(zero);
}

function check(call, i) {
    const invoke = (call.wait ? "await " : "") + "given" + i + "(" + call.inputs.map(literal).join(", ") + ")";
    const wrong = 'throw new Error("Unexpected result of ' + call.name + '");';
    if (call.throws !== undefined) {
        return [
            "try { " + invoke + "; } catch (error) {",
            "    if (error.message === " + literal(call.throws) + ") return;",
            "    throw move(error);",
            "}",
            wrong,
        ];
    }
    if (call.spread) {
        return [
            "let index: uint32 = 0;",
            "for (const item of " + invoke + ") {",
            ...call.gives.map((v, n) => "    if (index === " + n + " && (" + different("item", v) + ")) " + wrong),
            "    index += 1;",
            "}",
            "if (index !== " + call.gives.length + ") " + wrong,
        ];
    }
    const result = "value" + i;
    return ["const " + result + " = " + invoke + ";", "if (" + different(result, call.gives) + ") " + wrong];
}

function body(name, waits, lines) {
    return (
        "export " +
        (waits ? "async " : "") +
        "function " +
        name +
        "(): " +
        (waits ? "Task<void>" : "void") +
        " {\n" +
        lines.map(line => "    " + line + "\n").join("") +
        "}\n"
    );
}

// A helper outside each project can see only its exported functions.
function generated(files, stem) {
    let name = stem;
    for (let i = 1; [".ts", ".cs", ".rs", ".mojo"].some(ext => files.has("src/" + name + ext)); i++) {
        name = stem + "_" + i;
    }
    return name + ".ts";
}

export function application(projects) {
    const files = new Map(),
        imports = [],
        statements = [];
    let async = false;
    projects.forEach(({ sources, outcome, calls }, index) => {
        const standalone = projects.length === 1 && [...sources.keys()].some(path => /\.(cs|rs)$/.test(path));
        const folder = standalone ? "" : "example" + index + "/";
        for (const [path, code] of sources) {
            if (!path.startsWith("src/")) {
                throw new Error("Expected a source file in src");
            }
            if (path.endsWith(".mojo")) {
                files.set("src/__init__.mojo", "");
            }
            files.set("src/" + folder + path.slice(4), code);
        }
        const waits = calls.some(call => call.wait);
        const names = calls.map((call, i) => call.name + " as given" + i);
        const from = "import { " + names.join(", ") + ' } from "./' + folder + outcome.file.slice(4) + '";\n';
        const caller = generated(files, "verify" + index);
        files.set("src/" + caller, from + body("verify", waits, calls.flatMap(check)));
        imports.push("import { verify as run" + index + ' } from "./' + caller + '";');
        statements.push((waits ? "await " : "") + "run" + index + "();");
        async ||= waits;
    });
    const entry = "src/" + generated(files, "main");
    files.set(entry, imports.join("\n") + "\n" + body("main", async, statements));
    return { files, entry };
}

async function run(folder, [file, ...args], enableFeatures) {
    const env = { ...process.env, CARGO_NET_OFFLINE: "true", DOTNET_CLI_TELEMETRY_OPTOUT: "1" };
    for (;;) {
        const result = await new Promise(done =>
            execFile(file, args, { cwd: folder, env, timeout: 180000, maxBuffer: 8 << 20 }, (error, output, errors) =>
                done({ status: error === null ? 0 : error.code, output, text: output + errors }),
            ),
        );
        if (result.status === 0 || !enableFeatures || !(await enableFeatures(result.text))) {
            return result;
        }
    }
}

async function checked(folder, argv, enableFeatures) {
    const result = await run(folder, argv, enableFeatures);
    if (result.status !== 0) {
        throw new Error(argv.join(" ") + "\n" + result.text);
    }
    return result.output;
}

const read = path => JSON.parse(readFileSync(path, "utf8"));

async function dotnet(folder, packages) {
    const references = packages.map(
        ({ name }) => '    <ProjectReference Include="node_modules/' + name + "/" + name.split("/")[1] + '.csproj" />',
    );
    writeFileSync(
        join(folder, "app.csproj"),
        [
            '<Project Sdk="Microsoft.NET.Sdk">',
            "  <PropertyGroup>",
            "    <TargetFramework>net11.0</TargetFramework>",
            "    <OutputType>Exe</OutputType>",
            "    <AllowUnsafeBlocks>true</AllowUnsafeBlocks>",
            "    <Nullable>enable</Nullable>",
            "    <ImplicitUsings>enable</ImplicitUsings>",
            "    <Features>$(Features);runtime-async=on</Features>",
            "  </PropertyGroup>",
            "  <ItemGroup>",
            '    <Compile Remove="node_modules/**/*.cs" />',
            ...references,
            "  </ItemGroup>",
            "</Project>",
            "",
        ].join("\n"),
    );
    await checked(folder, ["dotnet", "restore", "--nologo", "-v:q", "-p:NuGetAudit=false", "--source", folder]);
}

async function crate(folder, { name }) {
    const path = "node_modules/" + name;
    const manifest = path + "/Cargo.toml";
    const metadata = await checked(folder, [
        "cargo",
        "metadata",
        "--offline",
        "--no-deps",
        "--format-version",
        "1",
        "--manifest-path",
        manifest,
    ]);
    const data = JSON.parse(metadata).packages.find(pkg => pkg.manifest_path === join(folder, manifest));
    if (!data) {
        throw new Error("No Cargo package at " + manifest);
    }
    return { name: data.name, path, available: new Set(Object.keys(data.features)) };
}

async function cargo(folder, packages) {
    const runtime = process.env.TSONIC_RUST_RUNTIME;
    if (!runtime) {
        throw new Error("Set TSONIC_RUST_RUNTIME to the prepared runtime crate.");
    }
    const path = "node_modules/@tsonic/rust/runtime";
    const destination = join(folder, path);
    mkdirSync(destination, { recursive: true });
    cpSync(runtime, destination, { recursive: true, filter: file => !file.endsWith("/target") });
    const settings = join(folder, "tsonic.json");
    const data = existsSync(settings) ? read(settings) : {};
    const output = (data.targets?.rust?.output ?? data.output ?? "out/{target}").replaceAll("{target}", "rust");
    const crates = [];
    for (const pkg of packages) {
        crates.push(await crate(folder, pkg));
    }
    const dependencies = crates.map(crate => crate.name + ' = { path = "' + crate.path + '" }');
    writeFileSync(
        join(folder, "Cargo.toml"),
        [
            "[package]",
            'name = "app"',
            'version = "0.1.0"',
            'edition = "2024"',
            "",
            "[dependencies]",
            'tsonic_runtime = { path = "' + path + '" }',
            ...dependencies,
            "",
            "[[bin]]",
            'name = "app"',
            "path = " + JSON.stringify(output + "/main.rs"),
            "[profile.release]",
            'panic = "abort"',
            "",
        ].join("\n"),
    );
    await checked(folder, ["cargo", "generate-lockfile", "--offline"]);

    // A re-export can need a different feature from the module the example names.
    // Each retry consumes at least one feature from the installed crate's metadata.
    return async text => {
        const match = /\bRUST_LINK Missing (features?) (.+?) of ([\w-]+)\. (.+)$/m.exec(text);
        if (!match) {
            return false;
        }
        const [, noun, list, name, suggestion] = match;
        const crate = crates.find(pkg => pkg.name === name);
        const flags = list.split(", ");
        if (!crate || noun !== (flags.length === 1 ? "feature" : "features")) {
            return false;
        }
        const value = flags.join(",");
        if (suggestion !== "Run cargo add --path '" + crate.path + "' --features " + value) {
            return false;
        }
        if (!flags.every(flag => crate.available.delete(flag))) {
            return false;
        }
        await checked(folder, ["cargo", "add", "--path", crate.path, "--features", value]);
        return true;
    };
}

const platforms = {
    csharp: {
        prepare: dotnet,
        build: ["dotnet", "build", "-c", "Release", "--no-restore", "-v:q", "-m:1"],
        execute: () => ["dotnet", "bin/Release/net11.0/app.dll"],
    },
    rust: {
        prepare: cargo,
        build: ["cargo", "build", "--release", "--locked", "--offline"],
        execute: folder => [resolve(folder, process.env.CARGO_TARGET_DIR ?? "target", "release/app")],
    },
};

export function nativeDriver(target) {
    const key = "TSONIC_" + target.toUpperCase() + "_COMMAND";
    const path = process.env[key];
    if (!path) {
        throw new Error("Set " + key + " to the compiler executable or its Node entry point.");
    }
    const command = path.endsWith(".mjs") ? [process.execPath, resolve(path)] : [resolve(path)];
    const platform = platforms[target];
    async function execute(folder) {
        await checked(folder, platform.build);
        return run(folder, platform.execute(folder));
    }
    async function compile(folder, packages, build) {
        const enableFeatures = await platform.prepare(folder, packages);
        return run(folder, [...command, build ? "build" : "check"], enableFeatures);
    }
    async function commands(folder, lines, packages) {
        const enableFeatures = await platform.prepare(folder, packages);
        for (const line of lines) {
            const [prefix, name, verb, ...args] = line.trim().split(/\s+/);
            if (
                prefix !== "npx" ||
                name !== "tsonic" ||
                !["new", "build", "check", "--version", "--help"].includes(verb)
            ) {
                throw new Error("Unrecognized handbook command " + line);
            }
            if (verb === "new" && args[0] === target) {
                args.shift();
            }
            await checked(folder, [...command, verb, ...args], enableFeatures);
            if (verb === "build") {
                const ran = await execute(folder);
                if (ran.status !== 0) {
                    throw new Error(line + "\n" + ran.text);
                }
            }
        }
    }
    return { compile, execute, commands };
}
