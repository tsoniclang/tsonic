import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { manifest, roots, version } from "../../libraries/tool.mjs";

function fields(toml) {
    const folder = mkdtempSync(join(tmpdir(), "tsonic-rust-manifest-"));
    writeFileSync(join(folder, "Cargo.toml"), toml);
    return manifest(folder);
}

test("the runtime is the crate in the installed backend", () => {
    const head = '[package]\nedition = "2024"\nrust-version = "1.98.1"\n[dependencies]\n';
    const folder = mkdtempSync(join(tmpdir(), "tsonic-rust-path-"));
    const runtime = "node_modules/@tsonic/rust/runtime";
    mkdirSync(join(folder, runtime), { recursive: true });
    writeFileSync(join(folder, runtime, "Cargo.toml"), `[package]\nname = "tsonic_runtime"\nversion = "${version()}"`);
    const path = `tsonic_runtime = { path = "./${runtime}" }`;
    writeFileSync(join(folder, "Cargo.toml"), head + path);
    assert.deepEqual(manifest(folder), ["", "2024", "1.98.1", "tsonic_runtime", version()]);
    writeFileSync(join(folder, "Cargo.toml"), head + path.replace("{", '{ package = "other",'));
    assert.equal(manifest(folder)[3], "");
    assert.equal(fields(head + 'tsonic_runtime = "1"')[3], "");
    assert.notEqual(fields(head + "tsonic_runtime = {")[0], "");
});

test("Cargo roots distinguish every binary from the library and ignore debug panic", () => {
    const folder = mkdtempSync(join(tmpdir(), "tsonic-rust-roots-"));
    writeFileSync(join(folder, "Cargo.toml"), `
[package]
name = "tool"
[lib]
path = "dist/lib.rs"
[[bin]]
name = "other"
path = "src/other.rs"
[[bin]]
name = "tool"
path = "dist/main.rs"
[profile.dev]
panic = "abort"`);
    assert.deepEqual(roots(folder), ["", "tool", "dist/lib.rs", "", "src/other.rs", "dist/main.rs"]);
});
