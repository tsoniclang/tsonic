// Bootstrap for Node. Return Cargo fields verbatim. The version policy lives in cargo.ts.
import { readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";
import { parse, stringify } from "smol-toml";

export function version() {
    return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
}

function workspaceRoot(folder, cargo) {
    if (typeof cargo.package?.workspace === "string") {
        return realpathSync(resolve(folder, cargo.package.workspace));
    }
    for (let dir = realpathSync(folder); ; dir = dirname(dir)) {
        const file = join(dir, "Cargo.toml");
        if (existsSync(file) && parse(readFileSync(file, "utf8")).workspace) {
            return dir;
        }
        if (dir === dirname(dir)) {
            throw Error("Cannot find [workspace] for inherited Cargo fields");
        }
    }
}

function resolved(folder, base, workspace, key, dep) {
    if (dep?.workspace === true) {
        const source = workspace?.dependencies?.[key];
        if (!source) {
            throw Error("Missing workspace.dependencies." + key);
        }
        const row = typeof source === "string" ? { version: source } : { ...source };
        if (dep.features) {
            row.features = [...(row.features ?? []), ...dep.features];
        }
        for (const field of ["optional", "default-features", "public"]) {
            if (dep[field] !== undefined) {
                row[field] = dep[field];
            }
        }
        dep = row;
        folder = base;
    }
    return typeof dep?.path === "string" ? { ...dep, path: resolve(folder, dep.path) } : dep;
}

export function manifest(folder) {
    try {
        const cargo = parse(readFileSync(join(folder, "Cargo.toml"), "utf8"));
        let dependency = cargo.dependencies?.tsonic_runtime;
        const keys = ["edition", "rust-version"];
        const inputs = [];
        if (dependency?.workspace === true || keys.some(key => cargo.package?.[key]?.workspace === true)) {
            const base = workspaceRoot(folder, cargo);
            inputs.push(join(base, "Cargo.toml"));
            const parent = parse(readFileSync(inputs[0], "utf8")).workspace;
            if (!parent) {
                throw Error("Expected [workspace]");
            }
            for (const key of keys) {
                if (cargo.package?.[key]?.workspace === true) {
                    const value = parent.package?.[key];
                    if (value === undefined) {
                        throw Error("Missing workspace.package." + key);
                    }
                    cargo.package[key] = value;
                }
            }
            dependency = resolved(folder, base, parent, "tsonic_runtime", dependency);
        }
        const [name, release] = runtime(folder, dependency);
        const fields = [cargo.package?.edition, cargo.package?.["rust-version"], name, release];
        return [
            "",
            ...fields.map(field =>
                field === undefined ? "" : typeof field === "string" ? field : "<inherited or invalid>",
            ),
            ...inputs,
        ];
    } catch (error) {
        return [error.message];
    }
}

export function roots(folder) {
    try {
        const cargo = parse(readFileSync(join(folder, "Cargo.toml"), "utf8"));
        const paths = Array.isArray(cargo.bin) ? cargo.bin.map(bin => bin.path) : [];
        const values = [cargo.package?.name, cargo.lib?.path, ...paths];
        return ["", ...values.map(field => (typeof field === "string" ? field : ""))];
    } catch (error) {
        return [error.message];
    }
}

function runtime(folder, dependency) {
    if (
        dependency?.optional === true ||
        typeof dependency?.path !== "string" ||
        (dependency.package !== undefined && dependency.package !== "tsonic_runtime")
    ) {
        return [];
    }
    try {
        const path = realpathSync(resolve(folder, dependency.path));
        if (path !== realpathSync(join(folder, "node_modules/@tsonic/rust/runtime"))) {
            return [];
        }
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

function run(folder, command, args, inspect = false, architecture = null) {
    const env = { ...process.env, CARGO_NET_OFFLINE: "true", CARGO_BUILD_JOBS: "1" };
    if (architecture !== null) {
        env.STD_ENV_ARCH = architecture;
    }
    if (inspect) {
        env.RUSTC_BOOTSTRAP = "1";
    }
    return execFileSync(command, args, {
        cwd: folder,
        env,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        maxBuffer: 128 * 1024 * 1024,
    });
}

export function toolVersion(folder, name) {
    if (name !== "rustc" && name !== "cargo" && name !== "rustdoc") {
        return "";
    }
    const program = name === "rustc" ? process.env.RUSTC || name : name;
    try {
        return run(folder, program, ["-V"]).trim();
    } catch {
        return "";
    }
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
    if (matches.length !== 1) {
        throw Error("Expected one active direct dependency named " + alias);
    }
    const pkg = graph.packages.find(p => p.id === matches[0].pkg);
    const lib = pkg.targets.find(t => t.kind.some(k => ["lib", "rlib", "proc-macro"].includes(k)));
    if (!lib) {
        throw Error("No library target for " + alias);
    }
    return { pkg, lib, features: graph.resolve.nodes.find(n => n.id === pkg.id).features };
}

function sources(root, state) {
    for (const entry of readdirSync(root, { withFileTypes: true }).sort((a, b) =>
        Buffer.compare(Buffer.from(a.name), Buffer.from(b.name)),
    )) {
        const path = join(root, entry.name);
        if (entry.isSymbolicLink()) {
            state.reusable = false;
            continue;
        }
        if (entry.isDirectory()) {
            if (![".git", "target", "node_modules"].includes(entry.name)) {
                sources(path, state);
            }
        } else if (entry.isFile()) {
            const data = readFileSync(path);
            state.files.set(path, digest(data));
            if (
                entry.name.endsWith(".rs") &&
                /\b(?:include\w*|env|option_env)\s*!|#\s*\[\s*path\b/.test(data.toString())
            ) {
                state.reusable = false;
            }
        }
    }
}

function snapshot(root, graph, selected, compiler, target) {
    const state = { files: new Map(), reusable: true };
    const lock = join(graph.workspace_root, "Cargo.lock");
    const locked = readFileSync(lock);
    state.files.set(lock, digest(locked));
    const pkg = selected.pkg;
    const entry = parse(locked.toString()).package?.find(
        row => row.name === pkg.name && row.version === pkg.version && (row.source ?? null) === pkg.source,
    );
    if (!entry) {
        throw Error("Missing Cargo.lock entry for " + pkg.id);
    }
    let checksum = entry.checksum;
    const reached = new Set();
    function visit(id) {
        if (reached.has(id)) {
            return;
        }
        reached.add(id);
        const pkg = graph.packages.find(p => p.id === id);
        const node = graph.resolve.nodes.find(n => n.id === id);
        if (pkg.targets.some(t => t.kind.some(k => ["custom-build", "proc-macro"].includes(k)))) {
            state.reusable = false;
        }
        const folder = dirname(pkg.manifest_path);
        sources(folder, state);
        // The selected crate is visited first. For path and git packages
        // record its own files before descending into the dependency graph.
        if (id === selected.pkg.id && !checksum) {
            checksum = digest(
                JSON.stringify(
                    [...state.files]
                        .filter(([file]) => file !== lock)
                        .map(([file, hash]) => [relative(folder, file), hash]),
                ),
            );
        }
        for (const edge of node.deps) {
            if (edge.dep_kinds.some(k => k.kind !== "dev")) {
                visit(edge.pkg);
            }
        }
    }
    visit(selected.pkg.id);
    const home = process.env.CARGO_HOME ?? join(homedir(), ".cargo");
    for (const name of ["config", "config.toml"]) {
        const path = join(home, name);
        if (existsSync(path)) {
            state.files.set(path, digest(readFileSync(path)));
        }
    }
    for (let dir = root; ; dir = dirname(dir)) {
        for (const file of ["config", "config.toml"]) {
            const path = join(dir, ".cargo", file);
            if (existsSync(path)) {
                state.files.set(path, digest(readFileSync(path)));
            }
        }
        if (dirname(dir) === dir) {
            break;
        }
    }
    const environment = Object.entries(process.env)
        .filter(([key]) => /^(CARGO|RUST|HOST|TARGET|PATH)/.test(key))
        .sort();
    const key = digest(JSON.stringify([compiler, target, environment, selected.pkg.id, graph, [...state.files]]));
    return { key, files: [...state.files.keys()], reusable: state.reusable, checksum };
}

// Only Cargo's intermediate artifacts are shared. Every inspection still
// writes Rustdoc JSON to its own empty target directory.
function intermediates(folder, graph, compiler, target) {
    const root = realpathSync(folder);
    const state = { files: new Map(), reusable: true };
    for (const pkg of graph.packages) {
        if (pkg.source !== null || dirname(pkg.manifest_path) === root) {
            continue;
        }
        sources(dirname(pkg.manifest_path), state);
    }
    const lock = digest(readFileSync(join(graph.workspace_root, "Cargo.lock")));
    const graphId = digest(JSON.stringify([compiler, target, lock, graph.resolve, [...state.files]]));
    const dir = join(root, "target/tsonic/read/build", graphId);
    if (/[{}]/.test(dir)) {
        return [];
    }
    return ["--config", "build.build-dir=" + JSON.stringify(dir)];
}

function inspect(folder, alias, compiler, target) {
    const graph = metadata(folder, target);
    const selected = resolveEdge(graph, folder, alias);
    const { pkg, lib, features } = selected;
    const before = snapshot(folder, graph, selected, compiler, target);
    const base = join(folder, "target/tsonic/read", before.key);
    const cache = join(base, "signature-private.json");
    let text;
    if (before.reusable && existsSync(cache)) {
        text = readFileSync(cache, "utf8");
    } else {
        mkdirSync(base, { recursive: true });
        const work = mkdtempSync(join(base, "inspection-"));
        run(
            folder,
            "cargo",
            [
                "rustdoc",
                ...intermediates(folder, graph, compiler, target),
                "--locked",
                "--offline",
                "--package",
                pkg.id,
                "--lib",
                ...(graph.workspace_members.includes(pkg.id) ? featureArgs(features) : []),
                "--target",
                target,
                "--target-dir",
                work,
                "--",
                "-Z",
                "unstable-options",
                "--document-private-items",
                "--document-hidden-items",
                "--output-format",
                "json",
            ],
            true,
        );
        text = readFileSync(join(work, target, "doc", lib.name + ".json"), "utf8");
        const after = snapshot(folder, metadata(folder, target), selected, compiler, target);
        if (after.key !== before.key) {
            throw Error("Dependency inputs changed during documentation inspection");
        }
        if (before.reusable && after.reusable) {
            JSON.parse(text);
            const temporary = join(work, "signature-private.json");
            writeFileSync(temporary, text);
            renameSync(temporary, cache);
        }
    }
    return {
        text,
        files: before.files,
        identity: pkg.id + "#" + before.key,
        crate: [pkg.name, pkg.version, before.checksum],
    };
}

function toolchain(folder, compiler, name, target) {
    const host = /^host: (.+)$/m.exec(compiler)[1];
    const release = /^release: (.+)$/m.exec(compiler)[1];
    const home = join(process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"), "toolchains");
    const rustc = process.env.RUSTC || "rustc";
    const active = run(folder, rustc, ["--print", "sysroot"]).trimEnd();
    const candidates = new Set([active, join(home, release + "-" + host), join(home, "stable-" + host)]);
    // Identical compiler builds may have different optional components.
    let root, source;
    for (const path of candidates) {
        const exe = path === active ? rustc : join(path, "bin/rustc");
        if (path !== active && (!existsSync(exe) || run(folder, exe, ["-vV"]) !== compiler)) {
            continue;
        }
        const doc = join(path, "bin/rustdoc");
        if (
            !existsSync(doc) ||
            run(folder, doc, ["-vV"])
                .replace(/^rustdoc /, "rustc ")
                .replace(/^binary: rustdoc$/m, "binary: rustc") !== compiler
        ) {
            continue;
        }
        const file = join(path, "share/doc/rust/json", name + ".json");
        if (target === host && existsSync(file)) {
            return { file };
        }
        if (existsSync(join(path, "lib/rustlib", target, "lib"))) {
            root ??= path;
        }
        const library = join(path, "lib/rustlib/src/rust/library");
        if (existsSync(join(library, name, "src/lib.rs"))) {
            source ??= library;
        }
        if (root && source) {
            return { root, source };
        }
    }
    if (source) {
        throw Error("Missing Rust target libraries for " + target);
    }
    throw Error(
        "Reading " +
            name +
            " needs matching rust-src or host rust-docs-json. Install the sources of this compiler (rust-src, with rustup run rustup component add rust-src)",
    );
}

function standardInputs(source, root, target, compiler, name) {
    const state = { files: new Map() };
    sources(source, state);
    const lib = join(root, "lib/rustlib", target, "lib");
    for (const entry of readdirSync(lib).sort()) {
        if (!entry.endsWith(".rmeta")) {
            continue;
        }
        const path = join(lib, entry);
        state.files.set(path, digest(readFileSync(path)));
    }
    const key = digest(JSON.stringify([name, compiler, target, [...state.files]]));
    return { key, files: [...state.files.keys()] };
}

function standard(folder, name, compiler, target) {
    const { root, file, source } = toolchain(folder, compiler, name, target);
    if (file) {
        const text = readFileSync(file, "utf8");
        return { identity: name + "#" + digest(compiler + target + text), files: [file], text };
    }
    const before = standardInputs(source, root, target, compiler, name);
    const out = join(folder, "target/tsonic/read", before.key);
    const cached = join(out, name + ".json");
    if (!existsSync(cached)) {
        mkdirSync(out, { recursive: true });
        const work = mkdtempSync(join(out, "rustdoc-"));
        const args = [
            join(source, name, "src/lib.rs"),
            "--sysroot",
            root,
            "--crate-name",
            name,
            "--edition=2024",
            "--target",
            target,
            "-Z",
            "unstable-options",
            "--output-format",
            "json",
            "-o",
            work,
        ];
        if (name === "std") {
            args.push("-Zcrate-attr=feature(rustc_private)", "--cfg", "backtrace_in_libstd");
            for (const dep of ["alloc", "cfg_if", "hashbrown", "std_detect", "rustc_demangle"]) {
                args.push("--extern", dep);
            }
        }
        run(folder, join(root, "bin/rustdoc"), args, true, target.split("-")[0]);
        if (standardInputs(source, root, target, compiler, name).key !== before.key) {
            throw Error("Rust sources changed");
        }
        const fresh = join(work, name + ".json");
        JSON.parse(readFileSync(fresh, "utf8"));
        renameSync(fresh, cached);
    }
    return { identity: name + "#" + before.key, files: before.files, text: readFileSync(cached, "utf8") };
}

// Preserve exact strings and field order. Offsets are in rows, not bytes.
function flatten(data) {
    const rows = [];
    function put(name, value) {
        const start = rows.length;
        const kind = value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
        rows.push(name, typeof value === "object" ? "" : String(value), kind, "");
        if (value && typeof value === "object") {
            for (const key of Object.keys(value)) {
                put(key, value[key]);
            }
        }
        rows[start + 3] = String(rows.length / 4);
    }
    put("", data);
    return rows;
}

export function documentation(folder, alias) {
    const read = ["std", "alloc", "core"].includes(alias) ? standard : inspect;
    try {
        const compiler = run(folder, read === standard ? process.env.RUSTC || "rustc" : "rustdoc", ["-vV"]);
        const target = process.env.CARGO_BUILD_TARGET ?? /^host: (.+)$/m.exec(compiler)?.[1];
        if (!target || !/^[a-zA-Z0-9_.-]+$/.test(target)) {
            throw Error("Expected a Rust target triple");
        }
        const doc = read(realpathSync(folder), alias, compiler, target);
        if (read === standard) {
            doc.crate = [alias, /^release: (.+)$/m.exec(compiler)?.[1] ?? "", digest(doc.text)];
        }
        return result(doc);
    } catch (error) {
        const message = String(error.stderr || error.message);
        return [
            read === standard
                ? message
                : message + "\nCheck Cargo.toml and run cargo fetch for missing locked dependencies.",
        ];
    }
}

// Cargo reports physical manifest paths, even below a linked project.
function dependencyPath(folder, installed) {
    return relative(realpathSync(folder), realpathSync(installed));
}

export function dependency(folder, packageFolder) {
    try {
        const target = process.env.CARGO_BUILD_TARGET ?? /^host: (.+)$/m.exec(run(folder, "rustdoc", ["-vV"]))[1];
        const graph = metadata(folder, target);
        const expected = realpathSync(join(packageFolder, "Cargo.toml"));
        const root = graph.packages.find(
            p => realpathSync(p.manifest_path) === realpathSync(join(folder, "Cargo.toml")),
        );
        const node = graph.resolve.nodes.find(n => n.id === root.id);
        const matches = node.deps.filter(
            d =>
                d.dep_kinds.some(k => k.kind === null) &&
                graph.packages.some(p => p.id === d.pkg && realpathSync(p.manifest_path) === expected),
        );
        if (matches.length === 1) {
            return ["", matches[0].name];
        }
        const path = dependencyPath(folder, packageFolder);
        return ["Add a distinct direct dependency using cargo add --path '" + path.replaceAll("'", "'\\''") + "'"];
    } catch (error) {
        return [error.message];
    }
}

function result(doc) {
    return [
        "",
        doc.identity,
        digest(doc.text),
        String(doc.files.length),
        ...(doc.crate ?? ["", "", ""]),
        ...doc.files,
    ].concat(flatten(JSON.parse(doc.text)));
}

function featureArgs(features) {
    return ["--no-default-features", ...(features.length ? ["--features", features.join(",")] : [])];
}

function localPackage(graph, folder) {
    const file = realpathSync(join(folder, "Cargo.toml"));
    const pkg = graph.packages.find(p => realpathSync(p.manifest_path) === file);
    if (!pkg) {
        throw Error("Cannot find the application package");
    }
    return pkg;
}

function dependencies(graph, folder) {
    const pkg = localPackage(graph, folder);
    const node = graph.resolve.nodes.find(n => n.id === pkg.id);
    return node.deps
        .filter(d => d.dep_kinds.some(k => k.kind === null))
        .map(d => {
            const features = graph.resolve.nodes.find(n => n.id === d.pkg).features;
            return JSON.stringify([d.name, d.pkg, features]);
        })
        .sort();
}

function probeManifest(folder, pkg, base) {
    const parent = parse(readFileSync(join(base, "Cargo.toml"), "utf8"));
    const original = parse(readFileSync(pkg.manifest_path, "utf8"));
    const probe = {
        package: { name: pkg.name, version: pkg.version, edition: pkg.edition, build: false, autobins: false },
        lib: { name: "tsonic_probe", path: "lib.rs" },
        workspace: {},
        features: original.features ?? {},
        dependencies: original.dependencies ?? {},
        target: original.target ?? {},
        patch: parent.patch ?? {},
    };
    function absolute(table, origin) {
        for (const [name, dep] of Object.entries(table ?? {})) {
            table[name] = resolved(origin, base, parent.workspace, name, dep);
        }
    }
    absolute(probe.dependencies, folder);
    for (const group of Object.values(probe.target)) {
        for (const key of ["dependencies", "build-dependencies", "dev-dependencies"]) {
            absolute(group[key], folder);
        }
    }
    for (const group of Object.values(probe.patch)) {
        absolute(group, base);
    }
    return stringify(probe);
}

// Each generated module identifier is paired with its explicit Rust source path.
export function application(folder, modules) {
    try {
        folder = realpathSync(folder);
        const compiler = run(folder, "rustdoc", ["-vV"]);
        const target = process.env.CARGO_BUILD_TARGET ?? /^host: (.+)$/m.exec(compiler)?.[1];
        if (!target || !/^[a-zA-Z0-9_.-]+$/.test(target)) {
            throw Error("Expected a Rust target triple");
        }
        const graph = metadata(folder, target);
        const pkg = localPackage(graph, folder);
        const lock = join(graph.workspace_root, "Cargo.lock");
        const files = [pkg.manifest_path, lock];
        if (graph.workspace_root !== folder) {
            files.push(join(graph.workspace_root, "Cargo.toml"));
        }
        const lines = [];
        for (let i = 0; i < modules.length; i += 2) {
            const name = modules[i];
            const path = realpathSync(resolve(folder, modules[i + 1]));
            if (!/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(name) || !path.endsWith(".rs") || /[\x00-\x1f]/.test(path)) {
                throw Error("Invalid native module " + name);
            }
            lines.push("#[path = " + JSON.stringify(path) + "] pub mod " + name + ";");
            files.push(path);
        }
        const base = join(folder, "target/tsonic/read/native");
        mkdirSync(base, { recursive: true });
        const work = mkdtempSync(join(base, "probe-"));
        const manifest = join(work, "Cargo.toml");
        const before = files.map(file => digest(readFileSync(file)));
        writeFileSync(manifest, probeManifest(folder, pkg, graph.workspace_root));
        writeFileSync(join(work, "lib.rs"), lines.join("\n"));
        writeFileSync(join(work, "Cargo.lock"), readFileSync(lock));
        const probe = metadata(work, target);
        if (JSON.stringify(dependencies(probe, work)) !== JSON.stringify(dependencies(graph, folder))) {
            throw Error("Native probe does not reproduce the locked dependency graph");
        }
        run(
            work,
            "cargo",
            [
                "rustdoc",
                ...intermediates(folder, graph, compiler, target),
                "--lib",
                "--locked",
                "--offline",
                "--target",
                target,
                "--target-dir",
                work,
                "--",
                "-Z",
                "unstable-options",
                "--document-private-items",
                "--document-hidden-items",
                "--output-format",
                "json",
            ],
            true,
        );
        if (files.some((file, i) => digest(readFileSync(file)) !== before[i])) {
            throw Error("Native inputs changed");
        }
        const text = readFileSync(join(work, target, "doc/tsonic_probe.json"), "utf8");
        return result({
            files,
            text,
            identity: pkg.id + "#" + digest(JSON.stringify([compiler, target, before, lines])),
        });
    } catch (error) {
        return [String(error.stderr || error.message)];
    }
}

export function feature(folder, alias, modules) {
    try {
        const target = process.env.CARGO_BUILD_TARGET ?? /^host: (.+)$/m.exec(run(folder, "rustdoc", ["-vV"]))[1];
        const { pkg, lib, features } = resolveEdge(metadata(folder, target), folder, alias);
        const root = readFileSync(lib.src_path, "utf8");
        const lines =
            /#\[\s*cfg\s*\(\s*feature\s*=\s*"([^"]+)"\s*\)\s*\]\s*#\[\s*path\s*=\s*"[^"]+"\s*\]\s*pub\s+mod\s+(\w+)\s*;/g;
        const selected = new Set(Array.isArray(modules) ? modules : [modules]);
        const missing = new Set();
        const gated = new Set();
        for (const [, name, module] of root.matchAll(lines)) {
            if (selected.has(module) && !features.includes(name)) {
                gated.add(module);
                missing.add(name);
            }
        }
        if (!missing.size) {
            return ["", ""];
        }
        const requested = [...missing].sort();
        const quote = word => (/^[a-zA-Z0-9_.,+/-]+$/.test(word) ? word : "'" + word.replaceAll("'", "'\\''") + "'");
        const args = ["cargo", "add"];
        if (pkg.source === null) {
            args.push("--path", dependencyPath(folder, dirname(pkg.manifest_path)));
        } else {
            args.push(pkg.name);
        }
        if (alias !== pkg.name.replaceAll("-", "_")) {
            args.push("--rename", alias);
        }
        args.push("--features", requested.join(","));
        return [
            "Missing " +
                (requested.length === 1 ? "feature " : "features ") +
                requested.join(", ") +
                " of " +
                pkg.name +
                ". Run " +
                args.map(quote).join(" "),
            [...selected].find(name => gated.has(name)),
        ];
    } catch (error) {
        return [error.message, ""];
    }
}
