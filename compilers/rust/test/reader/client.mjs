// The owning library supplies the client sources and the observations.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "smol-toml";
import { executable } from "../command/cli.mjs";
import { executeAsync, runtime, target } from "../support/build.mjs";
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
    const cargo = parse(readFileSync(join(dest, "Cargo.toml"), "utf8"));
    const crate = cargo.package.name;
    const binary = "app_" + randomUUID().replaceAll("-", "");
    const prepared = "node_modules/@tsonic/rust/runtime";
    cpSync(process.env.TSONIC_RUST_RUNTIME ?? runtime, join(folder, prepared), {
        recursive: true,
        filter: name => !name.endsWith("/target"),
    });
    const manifest = { private: true, type: "module", dependencies: { [pkg.name]: pkg.version } };
    writeFileSync(join(folder, "package.json"), JSON.stringify(manifest));
    writeFileSync(join(folder, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["rust"] }));
    writeFileSync(
        join(folder, "Cargo.toml"),
        `[package]
name = "app"
version = "0.1.0"
edition = "2024"

[[bin]]
name = "${binary}"
path = "out/rust/main.rs"

[dependencies]
tsonic_runtime = { path = "${prepared}" }
${JSON.stringify(crate)} = { path = ${JSON.stringify(path)} }

[profile.release]
panic = "abort"
`,
    );
    return { binary, crate, path, available: new Set(Object.keys(cargo.features ?? {})) };
}

// Only a request naming this installed dependency may change the client.
// Consume at least one new declared feature on every retry.
function requested(text, installed) {
    const match = /\bRUST_LINK Missing (features?) (.+?) of ([\w-]+)\. (.+)$/m.exec(text);
    if (!match || match[3] !== installed.crate) {
        return null;
    }
    const list = match[2].split(", ");
    if (match[1] !== (list.length === 1 ? "feature" : "features")) {
        return null;
    }
    const flags = list.join(",");
    if (match[4] !== "Run cargo add --path '" + installed.path + "' --features " + flags) {
        return null;
    }
    return list.every(feature => installed.available.delete(feature)) ? flags : null;
}

async function compile(folder, installed) {
    const path = resolve(process.env.TSONIC_RUST_NATIVE ?? (await executable()));
    const [tool, ...args] = path.endsWith(".mjs") ? [process.execPath, path] : [path];
    for (;;) {
        const result = await executeAsync(folder, tool, [...args, "build"]);
        if (result.status === 0) {
            return result;
        }
        const flags = requested(result.stdout + result.stderr, installed);
        if (!flags) {
            return result;
        }
        const added = await executeAsync(folder, "cargo", [
            "add",
            "--offline",
            "--path",
            installed.path,
            "--features",
            flags,
        ]);
        if (added.status !== 0) {
            return added;
        }
    }
}

function refused(child) {
    return { ok: false, code: "build", buildCode: child.status, output: child.stdout, errors: child.stderr };
}

function completed(child) {
    return { ok: true, code: child.status, output: child.stdout, errors: child.stderr };
}

export async function runClient(folder, provider, options = []) {
    const installed = install(folder, provider);
    const lock = await executeAsync(folder, "cargo", ["generate-lockfile", "--offline"]);
    if (lock.status !== 0) {
        return refused(lock);
    }
    const compiled = await compile(folder, installed);
    if (compiled.status !== 0) {
        return refused(compiled);
    }
    if (options.name === "miri") {
        const stacked = completed(await miri(folder, false, executeAsync));
        assert.equal(stacked.code, 0, stacked.output + stacked.errors);
        const tree = completed(await miri(folder, true, executeAsync));
        assert.equal(tree.code, 0, tree.output + tree.errors);
        assert.deepEqual(tree, stacked);
        return stacked;
    }
    const release = options.includes("-O3");
    const flags = options.map(flag => (flag === "-O3" ? "--release" : flag));
    const built = await executeAsync(folder, "cargo", ["build", "--offline", "--locked", "--quiet", ...flags]);
    if (built.status !== 0) {
        return refused(built);
    }
    assert.equal(built.stderr, "");
    const bin = join(target(folder), release ? "release" : "debug", installed.binary);
    return { ...completed(await executeAsync(folder, bin, [])), command: [bin] };
}
