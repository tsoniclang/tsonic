import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runtime as runtimeFolder } from "../support/build.mjs";
import { libraries } from "../programs/applications/packages.mjs";
import { buildCommand } from "../../build/bootstrap.mjs";

// All tests in this file share one staged command. Register its lifetime at file scope.
const command = process.env.TSONIC_RUST_COMMAND ? null : temporaryDirectory("rust command ");
let staged;
export async function executable() {
    if (process.env.TSONIC_RUST_COMMAND) {
        return process.env.TSONIC_RUST_COMMAND;
    }
    if (staged) {
        return staged;
    }
    staged = await buildCommand(command);
    return staged;
}

// Invoke both implementations whenever the native command has been staged.
export async function commandsForInputs() {
    const commands = [[process.execPath, await executable()]];
    if (process.env.TSONIC_RUST_NATIVE) {
        commands.push([process.env.TSONIC_RUST_NATIVE]);
    }
    return commands;
}

export function commandResult(command, cwd, action, status, env = process.env) {
    const [bin, ...args] = command;
    const run = spawnSync(bin, args.concat(action), { cwd, env, encoding: "utf8" });
    assert.ifError(run.error);
    assert.equal(run.signal, null, run.stderr);
    const report = run.stdout + run.stderr;
    assert.equal(run.status, status, report);
    return report;
}

// The projects of one test file share their inspected crates, as the projects below one installation do.
const inspections = temporaryDirectory("rust inspections ");

export function supplyRuntime(dir, shared = true) {
    const libs = fileURLToPath(libraries);
    const packages = join(dir, "node_modules/@tsonic");
    cpSync(runtimeFolder, join(packages, "rust/runtime"), { recursive: true });
    cpSync(join(libs, "common"), join(packages, "common"), { recursive: true });
    const platform = join(packages, "platform-rust");
    cpSync(join(libs, "platform/rust"), platform, { recursive: true });
    const manifest = join(platform, "Cargo.toml");
    const content = readFileSync(manifest, "utf8");
    const runtime = '"node_modules/@tsonic/rust/runtime"';
    assert.equal(content.split(runtime).length, 2);
    writeFileSync(manifest, content.replace(runtime, '"../rust/runtime"'));
    writeFileSync(
        join(dir, "package.json"),
        JSON.stringify({
            name: "probe",
            dependencies: {
                "@tsonic/common": "0.3.0",
                "@tsonic/rust": "0.3.0",
                "@tsonic/platform-rust": "0.3.0",
            },
        }),
    );
    const wrapper = {
        name: "@tsonic/rust",
        version: "0.3.0",
        tsonic: {
            target: "rust",
            runtime: {
                package: "@tsonic/common",
                platform: "@tsonic/platform-rust",
            },
        },
        dependencies: { "@tsonic/common": "0.3.0" },
    };
    writeFileSync(join(dir, "node_modules/@tsonic/rust/package.json"), JSON.stringify(wrapper));
    if (shared) {
        symlinkSync(inspections, join(dir, "node_modules/.cache"), "dir");
    }
}

// An application of one module that uses the installed libraries, with its lock file.
export function writeProgram(dir, source) {
    mkdirSync(join(dir, "src"));
    supplyRuntime(dir);
    writeFileSync(join(dir, "src/main.ts"), source);
    writeFileSync(join(dir, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    writeFileSync(
        join(dir, "Cargo.toml"),
        `[package]
name = "probe"
version = "0.1.0"
edition = "2024"
[[bin]]
name = "probe"
path = "out/rust/main.rs"
[dependencies]
tsonic_runtime = { path = "node_modules/@tsonic/rust/runtime" }
libc = "0.2"
platform_rust = { path = "node_modules/@tsonic/platform-rust" }
`,
    );
    const lock = spawnSync("cargo", ["generate-lockfile", "--offline"], { cwd: dir, encoding: "utf8" });
    assert.equal(lock.status, 0, lock.stderr);
}
