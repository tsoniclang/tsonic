import { temporaryDirectory } from "../support/temporary.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import test from "node:test";

const table = readFileSync(new URL("../../reader/standard.ts", import.meta.url), "utf8");
const release = /const release = "([^"]+)"/.exec(table)[1];
const exposed = /const exposed = "([^"]+)"/.exec(table)[1];
const canonical = /const canonical = "([^"]+)"/.exec(table)[1];
const methods = [...table.matchAll(/"(\w+)\((\w*)\)"/g)].map(([, name, args]) => ({ name, args }));
const targets = [...table.matchAll(/target !== "([^"]+)"/g)].map(m => m[1]);

function read(bin, args, options = {}) {
    return execFileSync(bin, args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, ...options });
}

function compiler() {
    const bin = process.env.RUSTC || "rustc";
    const version = read(bin, ["-vV"]);
    const host = /^host: (.+)$/m.exec(version)[1];
    const target = process.env.CARGO_BUILD_TARGET ?? host;
    assert.equal(/^release: (.+)$/m.exec(version)[1], release);
    assert.ok(targets.includes(target), target);
    const root = read(bin, ["--print", "sysroot"]).trim();
    const home = join(process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"), "toolchains");
    for (const path of new Set([root, join(home, release + "-" + host), join(home, "stable-" + host)])) {
        const source = join(path, "lib/rustlib/src/rust/library");
        if (!existsSync(join(source, "std/src/lib.rs"))) {
            continue;
        }
        if (read(join(path, "bin/rustc"), ["-vV"]) !== version) {
            continue;
        }
        return { bin, root, target, source };
    }
    assert.fail("Install matching rust-src for " + release);
}

function library(tool, name, mode) {
    const { source, root, target } = tool;
    const env = { ...process.env, RUSTC_BOOTSTRAP: "1", STD_ENV_ARCH: target.split("-")[0] };
    const args = [
        join(source, name, "src/lib.rs"),
        "--sysroot",
        root,
        "--crate-name",
        name,
        "--edition=2024",
        "--target",
        target,
    ];
    if (name === "std") {
        args.push("-Zcrate-attr=feature(rustc_private)", "--cfg", "backtrace_in_libstd");
        for (const dep of ["alloc", "cfg_if", "hashbrown", "std_detect", "rustc_demangle"]) {
            args.push("--extern", dep);
        }
    }
    if (mode === "expanded") {
        return read(tool.bin, [...args, "--crate-type=lib", "-Zunpretty=expanded"], { env });
    }
    const work = temporaryDirectory("rust-std-json-");
    read(join(root, "bin/rustdoc"), [...args, "-Zunstable-options", "--output-format=json", "-o", work], { env });
    return JSON.parse(readFileSync(join(work, name + ".json"), "utf8"));
}

// Expanded Rust has one impl header per block. An unknown header or a
// change in the form of the attribute must trigger a new review.
function additions(source) {
    let owner,
        pending = false;
    const names = [];
    for (const line of source.split("\n")) {
        if (/^\s*impl\b/.test(line)) {
            owner = /^\s*impl (\w+) \{$/.exec(line)?.[1];
        }
        if (line.trim() === "#[rustc_allow_incoherent_impl]") {
            assert.ok(owner && !pending, line);
            pending = true;
        }
        if (!pending || !/^\s*pub\s/.test(line)) {
            continue;
        }
        const name = /\bfn (\w+)/.exec(line)?.[1];
        assert.ok(name, line);
        if (!/^f(?:16|32|64|128)$/.test(owner)) {
            names.push(owner + "::" + name);
        }
        pending = false;
    }
    assert.equal(pending, false);
    return names.sort();
}

function id(doc, path) {
    const found = Object.entries(doc.paths).filter(([, row]) => row.path.join("::") === path);
    assert.equal(found.length, 1, path);
    return found[0][0];
}

function documented(doc) {
    const key = id(doc, canonical);
    const names = new Set();
    for (const row of Object.values(doc.index)) {
        const impl = row.inner.impl;
        if (!impl || impl.trait || String(impl.for.resolved_path?.id) !== key) {
            continue;
        }
        for (const child of impl.items) {
            names.add(doc.index[child].name);
        }
    }
    for (const { name } of methods) {
        assert.ok(!names.has(name), "Remove redundant supplemental row for " + name);
    }
    return names;
}

test("fully qualified item types and active additions agree with the pinned standard reader", () => {
    const tool = compiler();
    const type = exposed.split("::").at(-1);
    const expected = methods.map(m => type + "::" + m.name).sort();
    assert.deepEqual(additions(library(tool, "std", "expanded")), expected);
    const lines = methods.map(m => "const _: fn(" + m.args + ") -> " + exposed + " = " + exposed + "::" + m.name + ";");
    read(
        tool.bin,
        [
            "--target",
            tool.target,
            "--crate-type=lib",
            "--emit=metadata",
            "--out-dir",
            temporaryDirectory("rust-std-type-"),
            "-",
        ],
        { input: lines.join("\n") },
    );
});

test("the public reexport has the canonical identity and neither JSON supplies the added methods", () => {
    const tool = compiler();
    const std = library(tool, "std", "json");
    const key = id(std, canonical);
    const path = exposed.split("::");
    const name = path.pop();
    const module = std.index[id(std, path.join("::"))].inner.module;
    const rows = module.items
        .map(i => std.index[i])
        .filter(row => row.visibility === "public" && row.inner.use?.name === name);
    assert.equal(rows.length, 1);
    assert.equal(String(rows[0].inner.use.id), key);
    documented(std);
    assert.ok(documented(library(tool, "core", "json")).has("raw_os_error"));
});
