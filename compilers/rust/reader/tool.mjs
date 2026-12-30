// Bootstrap for Node. Return Cargo fields verbatim. The version policy lives in cargo.ts.
import { readFileSync, realpathSync } from "node:fs";
import { join, resolve } from "node:path";

export function version() {
    return JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
}

function project(folder) {
    const args = ["metadata", "--offline", "--no-deps", "--format-version", "1"];
    const graph = JSON.parse(ask(folder, "cargo", args));
    return { pkg: localPackage(graph, folder), base: graph.workspace_root };
}

export function cargoPackage(folder) {
    return project(folder).pkg;
}

export function manifest(folder) {
    try {
        const root = realpathSync(folder);
        const { pkg, base } = project(root);
        const workspace = realpathSync(base) === root ? [] : [realpathSync(join(base, "Cargo.toml"))];
        const [name, release] = runtime(root, pkg);
        return ["", pkg.edition, pkg.rust_version ?? "", name, release, ...workspace];
    } catch (error) {
        return [String(error.stderr || error.message)];
    }
}

export function roots(folder) {
    try {
        const root = realpathSync(folder);
        const { pkg } = project(root);
        const path = target => relative(root, target.src_path);
        const lib = pkg.targets.find(t => t.kind.some(k => ["lib", "rlib", "cdylib", "staticlib"].includes(k)));
        return ["", pkg.name, lib ? path(lib) : "", ...pkg.targets.filter(t => t.kind.includes("bin")).map(path)];
    } catch (error) {
        return [String(error.stderr || error.message)];
    }
}

function runtime(folder, pkg) {
    const expected = "tsonic_runtime";
    const dep = pkg.dependencies.find(
        row =>
            row.name === expected &&
            (row.rename ?? row.name) === expected &&
            row.kind === null &&
            !row.optional &&
            !row.target &&
            row.path,
    );
    if (dep) {
        const dir = join(folder, "node_modules/@tsonic/rust/runtime");
        if (existsSync(dir) && existsSync(dep.path) && realpathSync(dir) === realpathSync(dep.path)) {
            const runtime = project(dir).pkg;
            return [runtime.name, runtime.version];
        }
    }
    return ["", ""];
}

// Cargo owns the inventory. Only accept bytes with the full record written by Cargo.
export function archive(pkg, locked, homes) {
    const { name, version, source } = pkg;
    if (!/^[\w-]+$/.test(name) || !/^[\w.+-]+$/.test(version) || !source?.startsWith("registry+")) {
        throw Error("Invalid Cargo registry identity");
    }
    locked = locked.replaceAll("\r\n", "\n");
    const filename = name + "-" + version + ".crate";
    const record = [
        "[[package]]",
        ...Object.entries({ name, version, source }).map(([key, value]) => key + " = " + JSON.stringify(value)),
    ].join("\n");
    for (const home of homes) {
        const cache = join(home, "registry/cache");
        if (!existsSync(cache)) {
            continue;
        }
        for (const index of readdirSync(cache)) {
            const file = join(cache, index, filename);
            if (!existsSync(file)) {
                continue;
            }
            const bytes = readFileSync(file);
            const checksum = digest(bytes);
            if (locked.includes("\n" + record + '\nchecksum = "' + checksum + '"\n')) {
                return { bytes, checksum };
            }
        }
    }
    throw Error("No cached archive matches Cargo.lock for " + filename);
}

import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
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

// The answers of the tools and the file contents that the current reader has asked for.
const answers = new Map();
const graphs = new Map();
const contents = new Map();
const changed = "Dependency inputs changed during documentation inspection";

export function begin() {
    answers.clear();
    graphs.clear();
    contents.clear();
}

// A folder for one inspection. It is removed afterwards, also when the inspection fails.
function workspace(base, prefix, action) {
    mkdirSync(base, { recursive: true });
    const work = mkdtempSync(join(base, prefix));
    try {
        return action(work);
    } finally {
        rmSync(work, { recursive: true, force: true });
    }
}

// One question to a tool. A failed question is asked again.
function ask(folder, command, args) {
    const key = JSON.stringify([folder, command, args]);
    let answer = answers.get(key);
    if (answer === undefined) {
        answer = run(folder, command, args);
        answers.set(key, answer);
    }
    return answer;
}

function compilerCommand() {
    return process.env.RUSTC || "rustc";
}

// The first line of the long report is the short one.
export function toolVersion(folder, name) {
    if (name !== "rustc" && name !== "cargo" && name !== "rustdoc") {
        return "";
    }
    const program = name === "rustc" ? compilerCommand() : name;
    try {
        return ask(realpathSync(folder), program, ["-vV"]).split("\n")[0].trim();
    } catch {
        return "";
    }
}

function report(folder) {
    return ask(folder, "rustdoc", ["-vV"]);
}

function targetOf(report) {
    const target = process.env.CARGO_BUILD_TARGET ?? /^host: (.+)$/m.exec(report)?.[1];
    if (!target || !/^[a-zA-Z0-9_.-]+$/.test(target)) {
        throw Error("Expected a Rust target triple");
    }
    return target;
}

export function targetTriple(folder) {
    return targetOf(ask(realpathSync(folder), compilerCommand(), ["-vV"]));
}

function digest(value) {
    return createHash("sha256").update(value).digest("hex");
}

function metadata(folder, target) {
    const key = JSON.stringify([folder, target]);
    let graph = graphs.get(key);
    if (graph === undefined) {
        const args = ["metadata", "--format-version", "1", "--offline", "--locked", "--filter-platform", target];
        // The clock of the files is finer than this one.
        const start = Date.now() + 1;
        const answer = JSON.parse(run(folder, "cargo", args));
        const inputs = graphInputs(folder, answer);
        // Cargo could have read the file before or after such a change.
        if (inputs.some(([path]) => statSync(path).ctimeMs >= start)) {
            throw Error(changed);
        }
        graph = { answer, inputs };
        graphs.set(key, graph);
    }
    return graph.answer;
}

function cargoHome() {
    return process.env.CARGO_HOME ?? join(homedir(), ".cargo");
}

// The files that decide the graph of a folder, with their contents: the lock, each manifest outside of the registry, also
// those of packages that no crate uses, and the settings of Cargo.
function graphInputs(folder, graph) {
    const settings = [cargoHome()];
    for (let dir = folder; ; dir = dirname(dir)) {
        settings.push(join(dir, ".cargo"));
        if (dirname(dir) === dir) {
            break;
        }
    }
    const files = [join(graph.workspace_root, "Cargo.lock"), join(graph.workspace_root, "Cargo.toml")]
        .concat(graph.packages.filter(p => p.source === null).map(p => p.manifest_path))
        .concat(settings.flatMap(dir => ["config", "config.toml"].map(name => join(dir, name))).filter(existsSync));
    return [...new Set(files)].map(path => [path, contentOf(path).digest]);
}

// The graph is asked once. An inspection may use it only while the files that decided it are the same.
function unchanged(folder, target, graph) {
    const known = graphs.get(JSON.stringify([folder, target]));
    if (JSON.stringify(known.inputs) !== JSON.stringify(graphInputs(folder, graph))) {
        throw Error(changed);
    }
    return known.inputs;
}

// The content is read once for each state of the file. A write changes the state time, which no program can set.
function contentOf(path) {
    const { dev, ino, size, mtimeNs, ctimeNs } = statSync(path, { bigint: true });
    const state = [dev, ino, size, mtimeNs, ctimeNs].join(" ");
    let known = contents.get(path);
    if (known === undefined || known.state !== state) {
        const data = readFileSync(path);
        const reaches =
            path.endsWith(".rs") && /\b(?:include\w*|env|option_env)\s*!|#\s*\[\s*path\b/.test(data.toString());
        known = { state, digest: digest(data), reaches };
        contents.set(path, known);
    }
    return known;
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
            const content = contentOf(path);
            state.files.set(path, content.digest);
            if (content.reaches) {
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
    let checksum = pkg.source?.startsWith("registry+") ? archive(pkg, locked.toString(), [cargoHome()]).checksum : null;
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
    // Also the manifests of packages that this crate does not use: they decide the graph.
    for (const [path, hash] of unchanged(root, target, graph)) {
        state.files.set(path, hash);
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

function inspect(folder, alias, compiler, target, producer) {
    const graph = metadata(folder, target);
    const selected = resolveEdge(graph, producer, alias);
    const { pkg, lib, features } = selected;
    const before = snapshot(folder, graph, selected, compiler, target);
    const base = join(folder, "target/tsonic/read", before.key);
    const cache = join(base, "signature-private.json");
    let text;
    if (before.reusable && existsSync(cache)) {
        text = readFileSync(cache, "utf8");
    } else {
        text = workspace(base, "inspection-", work => {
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
            const text = readFileSync(join(work, target, "doc", lib.name + ".json"), "utf8");
            // The key holds every manifest that decides the graph, so the graph needs no second question.
            const after = snapshot(folder, graph, selected, compiler, target);
            if (after.key !== before.key) {
                throw Error(changed);
            }
            if (before.reusable && after.reusable) {
                JSON.parse(text);
                const temporary = join(work, "signature-private.json");
                writeFileSync(temporary, text);
                renameSync(temporary, cache);
            }
            return text;
        });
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
    const rustc = compilerCommand();
    const active = ask(folder, rustc, ["--print", "sysroot"]).trimEnd();
    const candidates = new Set([active, join(home, release + "-" + host), join(home, "stable-" + host)]);
    // Identical compiler builds may have different optional components.
    let root, source;
    for (const path of candidates) {
        const exe = path === active ? rustc : join(path, "bin/rustc");
        if (path !== active && (!existsSync(exe) || ask(folder, exe, ["-vV"]) !== compiler)) {
            continue;
        }
        const doc = join(path, "bin/rustdoc");
        if (
            !existsSync(doc) ||
            ask(folder, doc, ["-vV"])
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
        state.files.set(path, contentOf(path).digest);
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
        workspace(out, "rustdoc-", work => {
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
        });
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

export function cargoGraph(folder) {
    try {
        const root = realpathSync(folder);
        return [""].concat(flatten(metadata(root, targetOf(report(root)))));
    } catch (error) {
        return [String(error.stderr || error.message)];
    }
}

export function documentation(folder, alias, producer = folder) {
    const read = ["std", "alloc", "core"].includes(alias) ? standard : inspect;
    try {
        const root = realpathSync(folder);
        const compiler = read === standard ? ask(root, compilerCommand(), ["-vV"]) : report(root);
        const doc = read(root, alias, compiler, targetOf(compiler), producer);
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
        const project = realpathSync(folder);
        const graph = metadata(project, targetOf(report(project)));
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

// Cargo expands workspace field inheritance and resolves paths relative to their declaration.
function sourceFields(dep) {
    if (dep.path) {
        return { path: dep.path };
    }
    if (dep.source?.startsWith("git+")) {
        const [git, query] = dep.source.slice(4).split("#")[0].split("?");
        const fields = { git };
        for (const [key, value] of new URLSearchParams(query)) {
            if (!["branch", "tag", "rev"].includes(key)) {
                throw Error("Unknown Git dependency selector " + key);
            }
            fields[key] = value;
        }
        return fields;
    }
    return dep.registry ? { "registry-index": dep.registry } : {};
}

function table(name, fields) {
    const entries = Object.entries(fields).map(([key, value]) => key + " = " + JSON.stringify(value));
    return JSON.stringify(name) + " = { " + entries.join(", ") + " }";
}

function patches(graph) {
    const packages = new Map(graph.packages.map(p => [p.id, p]));
    const corrections = new Map();
    for (const node of graph.resolve.nodes) {
        const from = packages.get(node.id);
        for (const edge of node.deps) {
            const actual = packages.get(edge.pkg);
            for (const dep of from.dependencies) {
                if (
                    dep.name !== actual.name ||
                    !dep.source ||
                    actual.source?.split("#")[0] === dep.source ||
                    !edge.dep_kinds.some(k => k.kind === dep.kind && k.target === dep.target)
                ) {
                    continue;
                }
                const source = dep.source.replace(/^(registry|git)\+/, "").split("?")[0];
                const key =
                    "patch." + JSON.stringify(source) + "." + JSON.stringify(actual.name + "-" + actual.version);
                const origin = actual.source ? sourceFields(actual) : { path: dirname(actual.manifest_path) };
                corrections.set(key, table(actual.name, { package: actual.name, ...origin }));
            }
        }
    }
    return [...corrections].map(([key, value]) => key + value.slice(value.indexOf(" = ")));
}

function probeManifest(pkg, graph) {
    const quote = JSON.stringify;
    const lines = [
        ...patches(graph),
        "[package]",
        "name = " + quote(pkg.name),
        "version = " + quote(pkg.version),
        "edition = " + quote(pkg.edition),
        "build = false",
        "autobins = false",
        "[lib]",
        'name = "tsonic_probe"',
        'path = "lib.rs"',
        "[workspace]",
        "[features]",
    ];
    for (const [name, values] of Object.entries(pkg.features)) {
        lines.push(quote(name) + " = " + quote(values));
    }
    const groups = new Map();
    for (const dep of pkg.dependencies) {
        const target = dep.target ? "target." + quote(dep.target) + "." : "";
        const key = target + (dep.kind ? dep.kind + "-" : "") + "dependencies";
        if (!groups.has(key)) {
            groups.set(key, []);
        }
        const fields = {
            package: dep.name,
            version: dep.req,
            ...sourceFields(dep),
            features: dep.features,
            "default-features": dep.uses_default_features,
        };
        if (dep.optional) {
            fields.optional = true;
        }
        groups.get(key).push(table(dep.rename ?? dep.name, fields));
    }
    for (const [key, values] of groups) {
        lines.push("[" + key + "]", ...values);
    }
    return lines.join("\n") + "\n";
}

// Each generated module identifier is paired with its explicit Rust source path.
export function application(folder, modules) {
    try {
        folder = realpathSync(folder);
        const compiler = report(folder);
        const target = targetOf(compiler);
        const graph = metadata(folder, target);
        unchanged(folder, target, graph);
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
        return workspace(base, "probe-", work => {
            const manifest = join(work, "Cargo.toml");
            const before = files.map(file => digest(readFileSync(file)));
            writeFileSync(manifest, probeManifest(pkg, graph));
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
        });
    } catch (error) {
        return [String(error.stderr || error.message)];
    }
}

export function feature(folder, alias, modules) {
    try {
        const project = realpathSync(folder);
        const { pkg, lib, features } = resolveEdge(metadata(project, targetOf(report(project))), folder, alias);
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
