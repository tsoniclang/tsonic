import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { execFileSync, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { symlink } from "node:fs/promises";
import { manifest, roots, version } from "../../libraries/tool.mjs";

test("staging without the backend API reports the build step before creating any output", async () => {
    const root = mkdtempSync(join(tmpdir(), "rust unbuilt "));
    const scripts = join(root, "scripts");
    mkdirSync(scripts);
    await symlink(fileURLToPath(new URL("../../node_modules", import.meta.url)), join(root, "node_modules"), "dir");
    for (const file of ["command-package.mjs", "target-sources.mjs"]) {
        copyFileSync(new URL("../../scripts/" + file, import.meta.url), join(scripts, file));
    }
    const destination = join(root, "command");
    const result = spawnSync(process.execPath, [join(scripts, "command-package.mjs"), destination], { encoding: "utf8" });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /npm run build -- --runtime/);
    assert.equal(existsSync(destination), false);
});

test("the command package finds its native files through linked script and output folders", async () => {
    const folder = mkdtempSync(join(tmpdir(), "tsonic-rust-command-"));
    const scripts = join(folder, "scripts"), parent = join(folder, "deep", "inside"), link = join(folder, "link");
    await symlink(fileURLToPath(new URL("../../scripts", import.meta.url)), scripts, "dir");
    mkdirSync(parent, { recursive: true });
    await symlink(parent, link, "dir");
    execFileSync(process.execPath, [join(scripts, "command-package.mjs"), join(link, "package")], { timeout: 60_000 });
    const bytes = await import(join(parent, "package/src/backend/libraries/bytes.mjs"));
    assert.equal(bytes.input, (await import("../../libraries/bytes.mjs")).input);
});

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

test("Cargo roots distinguish every binary from the library and ignore panic profiles", () => {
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
    assert.deepEqual(roots(folder), ["", "tool", "dist/lib.rs", "src/other.rs", "dist/main.rs"]);
});

test("workspace fields and runtime paths resolve from the declaring root", () => {
    const root = mkdtempSync(join(tmpdir(), "rust-workspace-"));
    const folder = join(root, "members/app");
    const runtime = "members/app/node_modules/@tsonic/rust/runtime";
    mkdirSync(join(root, runtime), { recursive: true });
    writeFileSync(join(root, runtime, "Cargo.toml"), `[package]\nname="tsonic_runtime"\nversion="${version()}"`);
    const file = join(root, "Cargo.toml");
    const parent = `[workspace]
members=["members/app"]
[workspace.package]
edition="2024"
rust-version="1.98.1"
[workspace.dependencies]
tsonic_runtime={path="${runtime}"}`;
    writeFileSync(file, parent);
    const child = `[package]
edition.workspace=true
rust-version.workspace=true
[dependencies]
tsonic_runtime.workspace=true`;
    const local = join(folder, "Cargo.toml");
    writeFileSync(local, child);
    const expected = ["", "2024", "1.98.1", "tsonic_runtime", version(), realpathSync(file)];
    assert.deepEqual(manifest(folder), expected);
    writeFileSync(local, child.replace("[package]", '[package]\nworkspace="../.."'));
    assert.deepEqual(manifest(folder), expected);
    writeFileSync(local, child + "\ntsonic_runtime.optional=true");
    assert.equal(manifest(folder)[3], "");
    writeFileSync(file, parent.replace('edition="2024"', ""));
    assert.match(manifest(folder)[0], /workspace.package.edition/);
});
