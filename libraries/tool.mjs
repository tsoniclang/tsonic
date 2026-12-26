// Bootstrap for Node. Return Cargo fields verbatim. The version policy lives in cargo.ts.
import { readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse } from "smol-toml";

export function version() {
    return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
}

export function manifest(folder) {
    try {
        const cargo = parse(readFileSync(join(folder, "Cargo.toml"), "utf8"));
        const dependency = cargo.dependencies?.tsonic_runtime;
        const [name, release] = runtime(folder, dependency);
        const fields = [cargo.package?.edition, cargo.package?.["rust-version"], name, release];
        return ["", ...fields.map(field => field === undefined ? "" : typeof field === "string" ? field : "<inherited or invalid>")];
    } catch (error) {
        return [error.message];
    }
}

export function roots(folder) {
    try {
        const cargo = parse(readFileSync(join(folder, "Cargo.toml"), "utf8"));
        const paths = Array.isArray(cargo.bin) ? cargo.bin.map(bin => bin.path) : [];
        const values = [cargo.package?.name, cargo.lib?.path, cargo.profile?.release?.panic, ...paths];
        return ["", ...values.map(field => typeof field === "string" ? field : "")];
    } catch (error) {
        return [error.message];
    }
}

function runtime(folder, dependency) {
    if (dependency?.optional === true || typeof dependency?.path !== "string" || dependency.package !== undefined && dependency.package !== "tsonic_runtime") return [];
    try {
        const path = realpathSync(resolve(folder, dependency.path));
        if (path !== realpathSync(join(folder, "node_modules/@tsonic/rust/runtime"))) return [];
        const crate = parse(readFileSync(join(path, "Cargo.toml"), "utf8"));
        return [crate.package?.name, crate.package?.version];
    } catch {
        return [];
    }
}
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, relative } from "node:path";

function run(folder, command, args, inspect = false) {
    const env = { ...process.env, CARGO_NET_OFFLINE: "true", CARGO_BUILD_JOBS: "1" };
    if (inspect) env.RUSTC_BOOTSTRAP = "1";
    return execFileSync(command, args, {
        cwd: folder, env, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 128 * 1024 * 1024
    });
}

function digest(value) {
    return createHash("sha256").update(value).digest("hex");
}

function metadata(folder, target) {
    const args = ["metadata", "--format-version", "1", "--offline", "--locked", "--filter-platform", target];
    return JSON.parse(run(folder, "cargo", args));
}

function resolveEdge(graph, folder, alias) {
    const manifest = realpathSync(join(folder, "Cargo.toml"));
    const root = graph.packages.find(p => realpathSync(p.manifest_path) === manifest);
    const node = graph.resolve.nodes.find(n => n.id === root?.id);
    const matches = node?.deps.filter(d => d.name === alias && d.dep_kinds.some(k => k.kind === null)) ?? [];
    if (matches.length !== 1) throw Error("Expected one active direct dependency named " + alias);
    const pkg = graph.packages.find(p => p.id === matches[0].pkg);
    const lib = pkg.targets.find(t => t.kind.some(k => ["lib", "rlib"].includes(k)));
    if (!lib) throw Error("No library target for " + alias);
    return { pkg, lib };
}

function sources(root, state) {
    for (const entry of readdirSync(root, { withFileTypes: true }).sort((a,b) => a.name.localeCompare(b.name))) {
        const path = join(root, entry.name);
        if (entry.isSymbolicLink()) { state.reusable = false; continue; }
        if (entry.isDirectory()) {
            if (![".git", "target", "node_modules"].includes(entry.name)) sources(path, state);
        } else if (entry.isFile()) {
            const data = readFileSync(path);
            state.files.set(path, digest(data));
            if (entry.name.endsWith(".rs") && /\b(?:include\w*|env|option_env)\s*!|#\s*\[\s*path\b/.test(data.toString())) state.reusable = false;
        }
    }
}

function snapshot(graph, selected, compiler, target) {
    const state = { files: new Map(), reusable: true };
    const lock = join(graph.workspace_root, "Cargo.lock");
    const locked = readFileSync(lock);
    state.files.set(lock, digest(locked));
    const reached = new Set();
    function visit(id) {
        if (reached.has(id)) return;
        reached.add(id);
        const pkg = graph.packages.find(p => p.id === id);
        const node = graph.resolve.nodes.find(n => n.id === id);
        if (pkg.targets.some(t => t.kind.some(k => ["custom-build", "proc-macro"].includes(k)))) state.reusable = false;
        sources(dirname(pkg.manifest_path), state);
        for (const edge of node.deps) if (edge.dep_kinds.some(k => k.kind !== "dev")) visit(edge.pkg);
    }
    visit(selected.pkg.id);
    for (let dir = graph.workspace_root; ; dir = dirname(dir)) {
        for (const file of ["config", "config.toml"]) {
            const path = join(dir, ".cargo", file);
            if (existsSync(path)) state.files.set(path, digest(readFileSync(path)));
        }
        if (dirname(dir) === dir) break;
    }
    const environment = Object.entries(process.env).filter(([key]) => /^(CARGO|RUST|HOST|TARGET|PATH)/.test(key)).sort();
    const key = digest(JSON.stringify([compiler, target, environment, selected.pkg.id, graph, [...state.files]]));
    return { key, files: [...state.files.keys()], reusable: state.reusable };
}

function inspect(folder, alias, compiler, target) {
    const graph = metadata(folder, target);
    const selected = resolveEdge(graph, folder, alias);
    const { pkg, lib } = selected;
    const before = snapshot(graph, selected, compiler, target);
    const base = join(folder, "target/tsonic/read", before.key);
    const cache = join(base, "signature.json");
    let text;
    if (before.reusable && existsSync(cache)) text = readFileSync(cache, "utf8");
    else {
        mkdirSync(base, { recursive: true });
        const work = mkdtempSync(join(base, "inspection-"));
        run(folder, "cargo", ["rustdoc", "--locked", "--offline", "--package", pkg.id, "--lib",
            "--target", target, "--target-dir", work, "--", "-Z", "unstable-options", "--output-format", "json"], true);
        text = readFileSync(join(work, target, "doc", lib.name + ".json"), "utf8");
        const after = snapshot(metadata(folder, target), selected, compiler, target);
        if (after.key !== before.key) throw Error("Dependency inputs changed during documentation inspection");
        if (before.reusable && after.reusable) {
            JSON.parse(text);
            const temporary = join(work, "signature.json");
            writeFileSync(temporary, text);
            renameSync(temporary, cache);
        }
    }
    return { text, files: before.files, identity: pkg.id + "#" + before.key };
}

function standard(folder, name, compiler, target) {
    const host = /^host: (.+)$/m.exec(compiler)[1];
    const release = /^release: (.+)$/m.exec(compiler)[1];
    const home = process.env.RUSTUP_HOME ?? join(homedir(), ".rustup");
    const root = process.env.RUSTDOC ? dirname(dirname(realpathSync(process.env.RUSTDOC)))
        : join(home, "toolchains", release + "-" + host);
    if (!existsSync(join(root, "bin/rustdoc")) || run(folder, join(root, "bin/rustdoc"), ["-vV"]) !== compiler)
        throw Error("Set RUSTDOC to the matching toolchain's rustdoc executable");
    const file = join(root, "share/doc/rust/json", name + ".json");
    const identity = name + "#" + digest(compiler + target);
    if (existsSync(file)) return { identity, files: [file], text: readFileSync(file, "utf8") };
    const source = join(root, "lib/rustlib/src/rust/library", name, "src/lib.rs");
    if (!existsSync(source)) throw Error("Reading " + name + " needs matching rust-src or rust-docs-json");
    const out = join(folder, "target/tsonic/read", digest(identity));
    mkdirSync(out, { recursive: true });
    run(folder, "rustdoc", [source, "--crate-name", name, "--edition=2024", "--target", target,
        "-Z", "unstable-options", "--output-format", "json", "-o", out], true);
    return { identity, files: [source], text: readFileSync(join(out, name + ".json"), "utf8") };
}

// Preserve exact strings and field order. Offsets are in rows, not bytes.
function flatten(data) {
    const rows = [];
    function put(name, value) {
        const start = rows.length;
        const kind = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
        rows.push(name, typeof value === "object" ? "" : String(value), kind, "");
        if (value && typeof value === "object") for (const key of Object.keys(value)) put(key, value[key]);
        rows[start + 3] = String(rows.length / 4);
    }
    put("", data);
    return rows;
}

export function documentation(folder, alias) {
    try {
        const compiler = run(folder, "rustdoc", ["-vV"]);
        const target = process.env.CARGO_BUILD_TARGET ?? /^host: (.+)$/m.exec(compiler)?.[1];
        if (!target || !/^[a-zA-Z0-9_.-]+$/.test(target)) throw Error("Expected a Rust target triple");
        const read = ["std", "alloc", "core"].includes(alias) ? standard : inspect;
        const doc = read(realpathSync(folder), alias, compiler, target);
        const data = JSON.parse(doc.text);
        return ["", doc.identity, digest(doc.text), String(doc.files.length), ...doc.files, ...flatten(data)];
    } catch (error) {
        return [String(error.stderr || error.message) + "\nCheck Cargo.toml and run cargo fetch for missing locked dependencies."];
    }
}

export function dependency(folder, packageFolder) {
    try {
        const target = process.env.CARGO_BUILD_TARGET ?? /^host: (.+)$/m.exec(run(folder, "rustdoc", ["-vV"]))[1];
        const graph = metadata(folder, target);
        const expected = realpathSync(join(packageFolder, "Cargo.toml"));
        const root = graph.packages.find(p => realpathSync(p.manifest_path) === realpathSync(join(folder, "Cargo.toml")));
        const node = graph.resolve.nodes.find(n => n.id === root.id);
        const matches = node.deps.filter(d => d.dep_kinds.some(k => k.kind === null) &&
            graph.packages.some(p => p.id === d.pkg && realpathSync(p.manifest_path) === expected));
        if (matches.length === 1) return ["", matches[0].name];
        const path = relative(folder, packageFolder);
        return ["Add a distinct direct dependency using cargo add --path '" + path.replaceAll("'", "'\\''") + "'"];
    } catch (error) { return [error.message]; }
}
