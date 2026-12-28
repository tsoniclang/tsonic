// Create a fresh Rust input package for one generation of the native command.
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { nativeSources } from "./command-package.mjs";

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
node-rust = { path = "node_modules/@tsonic/node-rust" }
toml = "1"
serde_json = { version = "1", features = ["preserve_order"] }
sha2 = "0.11"
tempfile = "3"

[profile.release]
panic = "abort"
`;
}

export async function installProvider(destination, runtime, node) {
    const scope = join(destination, "node_modules/@tsonic");
    const provider = JSON.parse(await readFile(join(node, "package.json"), "utf8"));
    if (provider.name !== "@tsonic/node-rust") throw Error("Expected @tsonic/node-rust");
    await readFile(join(runtime, "pattern_reader.rs"));
    await cp(runtime, join(scope, "rust/runtime"), { recursive: true });
    for (const item of ["Cargo.toml", "src", "package.json", "tsonic.json"]) {
        await cp(join(node, item), join(scope, "node-rust", item), { recursive: true });
    }
    return { [provider.name]: provider.version };
}

async function install(destination, runtime, node) {
    const dependencies = await installProvider(destination, runtime, node);
    const { version } = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
    await writeFile(join(destination, "package.json"), JSON.stringify({ name: "tsonic-rust", version, private: true, dependencies }));
    await writeFile(join(destination, "Cargo.toml"), manifest(version));
    await writeFile(join(destination, "tsonic.json"), JSON.stringify({ main: "src/backend/command/main.ts", targets: ["rust"] }));
}

export async function nativeCommand(destination, runtime, node) {
    await mkdir(destination);
    await install(destination, runtime, node);
    for (const [file, { text, rules }] of await nativeSources()) {
        const out = join(destination, "src", file);
        await mkdir(dirname(out), { recursive: true });
        await writeFile(out, text);
        if (rules === null) continue;
        if (file !== "backend/libraries/tool.ts") throw Error("Missing Rust implementation of " + file);
        await writeFile(join(dirname(out), "tool.rules.json"), JSON.stringify(rules));
        for (const name of ["workspace.rs", "tool.rs"]) {
            await cp(join(root, "libraries", name), join(dirname(out), name));
        }
    }
}

if (import.meta.main) {
    if (process.argv.length !== 5) throw Error("Usage: node scripts/native-command.mjs NEW_DIRECTORY STAGED_RUNTIME NODE_RUST");
    await nativeCommand(...process.argv.slice(2).map(path => resolve(path)));
}
