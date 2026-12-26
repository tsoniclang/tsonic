import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const runtime = process.env.TSONIC_RUST_TEST_RUNTIME ?? fileURLToPath(new URL("../../dist/runtime", import.meta.url));

// This manifest belongs to the test client. The backend emits only source.
export function application(project) {
    assert.equal(project.manifest.start, true);
    const folder = mkdtempSync(join(tmpdir(), "tsonic-rust-client-"));
    const root = join(folder, "out", "rust");
    const paths = new Set();
    for (const file of project.files) {
        const destination = resolve(root, file.path);
        assert.ok(destination.startsWith(root + sep) && destination.endsWith(".rs"), file.path);
        assert.ok(!paths.has(destination), destination);
        paths.add(destination);
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, file.text);
    }
    assert.ok(paths.has(join(root, "main.rs")));
    writeFileSync(join(folder, "Cargo.toml"), `[package]
name = "application"
version = "0.0.0"
publish = false
edition = "2024"

[[bin]]
name = "application"
path = "out/rust/main.rs"

[dependencies]
tsonic_runtime = { path = ${JSON.stringify(runtime)} }

[profile.release]
panic = "abort"
`);
    return folder;
}

function target(folder) {
    return process.env.CARGO_TARGET_DIR ? resolve(process.env.CARGO_TARGET_DIR) : join(folder, "target");
}

export function execute(cwd, tool, args, env = {}) {
    const child = spawnSync(tool, args, {
        cwd, encoding: "utf8", timeout: 120_000,
        env: { ...process.env, CARGO_BUILD_JOBS: process.env.CARGO_BUILD_JOBS ?? "1", CARGO_TARGET_DIR: target(cwd), ...env },
    });
    if (child.error) throw child.error;
    assert.equal(child.signal, null, child.stderr);
    return child;
}

export function build(folder, release, name = "application") {
    const profile = release ? ["--release"] : [];
    const built = execute(folder, "cargo", ["build", "--keep-going", "--quiet", "--offline", ...profile]);
    assert.equal(built.status, 0, built.stderr);
    assert.equal(built.stderr, "");
    return join(target(folder), release ? "release" : "debug", name);
}
