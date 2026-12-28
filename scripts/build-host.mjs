// Stage only the requested private service. The target owns the ABI and
// writes the entry while it still has the selected source signatures.
import { execFileSync } from "node:child_process";
import { copyFile, cp, mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { commandPackage } from "./command-package.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const json = async path => JSON.parse(await readFile(path, "utf8"));
const symbol = "tsonic_host_fs_rename_v1";

function run(command, args, cwd) {
    const env = { ...process.env, CARGO_NET_OFFLINE: "true", CARGO_TARGET_DIR: join(cwd, "target") };
    execFileSync(command, args, { env, cwd, stdio: "inherit" });
}

async function stage(libs, output, directory, { name, prefix, version }) {
    const origin = join(libs, directory);
    const pkg = await json(join(origin, "package.json"));
    const manifest = await json(join(origin, "tsonic.json"));
    if (pkg.name !== name || !pkg.private || pkg.version !== version ||
        manifest.name !== prefix || !manifest.targets.includes("rust")) {
        throw Error("Incompatible private Rust package " + directory);
    }
    await mkdir(output, { recursive: true });
    await cp(join(origin, "src"), join(output, "src"), { recursive: true });
    if (directory === "host") {
        if (pkg.dependencies?.["@tsonic/platform-rust"] !== version) throw Error("Host provider version mismatch");
        manifest.targets = { rust: { exports: { "src/fs.ts": ["rename"] }, hostService: "host:fs.rename" } };
    }
    await writeFile(join(output, "tsonic.json"), JSON.stringify(manifest));
    await writeFile(join(output, "package.json"), JSON.stringify(pkg));
}

async function build(libs, output) {
    const version = (await json(join(root, "package.json"))).version;
    const project = join(output, "service");
    const packages = join(project, "node_modules/@tsonic");
    await mkdir(output);
    await stage(libs, project, "host", { name: "@tsonic/platform-host", prefix: "host:", version });
    await stage(libs, join(packages, "platform-rust"), "platform-rust", { name: "@tsonic/platform-rust", prefix: "platform:", version });
    await stage(libs, join(packages, "common"), "common", { name: "@tsonic/common", prefix: "common:", version });
    await cp(join(root, "dist/runtime"), join(packages, "rust/runtime"), { recursive: true });
    await writeFile(join(project, "Cargo.toml"), `[package]
name = "tsonic_host"
version = "${version}"
publish = false
edition = "2024"

[lib]
path = "out/rust/lib.rs"
crate-type = ["staticlib"]

[dependencies]
tsonic_runtime = { path = "node_modules/@tsonic/rust/runtime" }

[profile.release]
panic = "unwind"
`);
    const command = join(output, "compiler");
    await commandPackage(command);
    const js = join(dirname(fileURLToPath(import.meta.resolve("@tsonic/javascript"))), "start.mjs");
    run(process.execPath, [js, "build"], command);
    run("cargo", ["generate-lockfile", "--offline"], project);
    run(process.execPath, [join(command, "out/js/start.mjs"), "build"], project);
    const manifest = await json(join(project, "out/rust/manifest.json"));
    if (manifest.start !== "lib.rs" || manifest.exports.length !== 1 || manifest.exports[0].symbol !== symbol)
        throw Error("Missing the selected Rust service export " + symbol);
    if (!manifest.files.includes("fault.rs")) throw Error("Missing checked host failure report");
    await copyFile(join(project, "out/rust/fault.rs"), join(packages, "rust/runtime/fault.rs"));
    run("cargo", ["build", "--offline", "--locked", "--release", "--lib"], project);
    const library = join(output, "libtsonic_host.a");
    await copyFile(join(project, "target/release/libtsonic_host.a"), library);
    console.log(library);
}

if (process.argv.length !== 4) throw Error("Usage: node scripts/build-host.mjs LIBS FRESH_OUTPUT_DIRECTORY");
await build(await realpath(process.argv[2]), resolve(process.argv[3]));
