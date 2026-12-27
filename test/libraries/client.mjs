// The owning library supplies the client sources and the observations.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "smol-toml";
import { executable } from "../command/cli.mjs";
import { execute, runtime, target } from "../support/build.mjs";
import { miri } from "../support/miri.mjs";

export function memoryCheck() {
    return { name: "miri" };
}

function install(folder, provider) {
    const pkg = JSON.parse(readFileSync(join(provider, "package.json"), "utf8"));
    const path = "node_modules/" + pkg.name;
    const dest = join(folder, path);
    mkdirSync(dest, { recursive: true });
    for (const file of ["package.json", ...pkg.files]) {
        cpSync(join(provider, file), join(dest, file), { recursive: true });
    }
    const crate = parse(readFileSync(join(dest, "Cargo.toml"), "utf8")).package.name;
    const prepared = "node_modules/@tsonic/rust/runtime";
    cpSync(process.env.TSONIC_RUST_RUNTIME ?? runtime, join(folder, prepared), {
        recursive: true, filter: name => !name.endsWith("/target"),
    });
    const manifest = { private: true, type: "module", dependencies: { [pkg.name]: pkg.version } };
    writeFileSync(join(folder, "package.json"), JSON.stringify(manifest));
    writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    writeFileSync(join(folder, "Cargo.toml"), `[package]
name = "app"
version = "0.1.0"
edition = "2024"

[[bin]]
name = "app"
path = "out/rust/main.rs"

[dependencies]
tsonic_runtime = { path = "${prepared}" }
${JSON.stringify(crate)} = { path = ${JSON.stringify(path)} }

[profile.release]
panic = "abort"
`);
}

function refused(child) {
    return { ok: false, code: "build", buildCode: child.status, output: child.stdout, errors: child.stderr };
}

function completed(child) {
    return { ok: true, code: child.status, output: child.stdout, errors: child.stderr };
}

export async function runClient(folder, provider, options = []) {
    install(folder, provider);
    const lock = execute(folder, "cargo", ["generate-lockfile", "--offline"]);
    if (lock.status !== 0) return refused(lock);
    const path = resolve(process.env.TSONIC_RUST_NATIVE ?? await executable());
    const command = path.endsWith(".mjs") ? execute(folder, process.execPath, [path, "build"]) : execute(folder, path, ["build"]);
    if (command.status !== 0) return refused(command);
    if (options.name === "miri") {
        const stacked = completed(miri(folder, false));
        assert.equal(stacked.code, 0, stacked.output + stacked.errors);
        const tree = completed(miri(folder, true));
        assert.equal(tree.code, 0, tree.output + tree.errors);
        assert.deepEqual(tree, stacked);
        return stacked;
    }
    const release = options.includes("-O3");
    const flags = options.map(flag => flag === "-O3" ? "--release" : flag);
    const built = execute(folder, "cargo", ["build", "--offline", "--locked", "--quiet", ...flags]);
    if (built.status !== 0) return refused(built);
    assert.equal(built.stderr, "");
    const bin = join(target(folder), release ? "release" : "debug", "app");
    return completed(execute(folder, bin, []));
}
