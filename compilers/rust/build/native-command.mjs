// Create a fresh Rust input package for one generation of the native command.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compilerImports, nativeSources } from "./command-package.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));

function manifest(version) {
    return `[package]
name = "tsonic-rust"
edition = "2024"
rust-version = "1.98.1"
version = "${version}"
publish = false

[[bin]]
name = "tsonic-rust"
path = "out/rust/main.rs"

[dependencies]
tsonic_runtime = { path = "node_modules/@tsonic/rust/runtime" }
platform_rust = { path = "node_modules/@tsonic/platform-rust" }
libc = "0.2"
toml = "1"
serde_json = { version = "1", features = ["preserve_order"] }
sha2 = "0.11"
tempfile = "3"

[profile.release]
panic = "abort"
`;
}

const manifestOf = async folder => JSON.parse(await readFile(join(folder, "package.json"), "utf8"));

async function stagePackage(scope, libs, [directory, name, prefix], version) {
    const source = join(libs, directory);
    const pkg = await manifestOf(source);
    const config = JSON.parse(await readFile(join(source, "tsonic.json"), "utf8"));
    if (
        pkg.name !== "@tsonic/" + name ||
        pkg.version !== version ||
        config.name !== prefix ||
        !config.targets.includes("rust")
    ) {
        throw Error("Incompatible Rust package " + source);
    }
    const target = join(scope, name);
    await mkdir(target);
    for (const item of ["package.json", ...pkg.files]) {
        if (!/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(item)) {
            throw Error("Expected a package entry in " + source);
        }
        if (name === "platform-rust" && item === "Cargo.toml") {
            // The staged provider and backend are siblings, with one runtime crate.
            const manifest = await readFile(join(source, item), "utf8");
            const runtime = '"node_modules/@tsonic/rust/runtime"';
            if (manifest.split(runtime).length !== 2) {
                throw Error("Expected one runtime path in the Rust provider");
            }
            await writeFile(join(target, item), manifest.replace(runtime, '"../rust/runtime"'), { flag: "wx" });
        } else {
            await cp(join(source, item), join(target, item), { recursive: true });
        }
    }
    return pkg.name;
}

export async function installProvider(destination, runtime, libs) {
    const { stageBackend } = await import(
        new URL("../../../tools/release/src/release.mjs", import.meta.resolve("@tsonic/host/build"))
    );
    const scope = join(destination, "node_modules/@tsonic");
    const { version } = await manifestOf(root);
    await readFile(join(runtime, "lib.rs"));
    await mkdir(scope, { recursive: true });
    stageBackend(join(scope, "rust"), "rust", version);
    await cp(runtime, join(scope, "rust/runtime"), { recursive: true });
    const dependencies = { "@tsonic/rust": version };
    const packages = [
        ["common", "common", "common:"],
        ["platform/rust", "platform-rust", "platform:"],
        ["modules/js/native", "globals-native", "js:"],
        ["modules/node/native", "node-native", "node:"],
    ];
    for (const entry of packages) {
        const installed = await stagePackage(scope, libs, entry, version);
        dependencies[installed] = version;
    }
    return dependencies;
}

async function install(destination, runtime, libs) {
    const dependencies = await installProvider(destination, runtime, libs);
    const { version } = await manifestOf(root);
    await writeFile(
        join(destination, "package.json"),
        JSON.stringify({ name: "tsonic-rust", version, private: true, dependencies }),
    );
    await writeFile(join(destination, "Cargo.toml"), manifest(version));
    await writeFile(
        join(destination, "tsonic.json"),
        JSON.stringify({ main: "src/backend/command/main.ts", autoImport: compilerImports, targets: ["rust"] }),
    );
}

export async function nativeCommand(destination, runtime, libs) {
    await mkdir(destination);
    await install(destination, runtime, libs);
    for (const [file, { text, native }] of await nativeSources()) {
        const out = join(destination, "src", file);
        await mkdir(dirname(out), { recursive: true });
        await writeFile(out, text);
        if (native === null) {
            continue;
        }
        if (file !== "backend/libraries/tool.ts") {
            throw Error("Missing Rust implementation of " + file);
        }
        for (const name of ["workspace.rs", "tool.rs"]) {
            await cp(join(root, "reader", name), join(dirname(out), name));
        }
    }
}

if (import.meta.main) {
    if (process.argv.length !== 5) {
        throw Error("Usage: node build/native-command.mjs NEW_DIRECTORY STAGED_RUNTIME LIBS");
    }
    await nativeCommand(...process.argv.slice(2).map(path => resolve(path)));
}
