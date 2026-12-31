// Bootstrap for Node. Return Cargo fields verbatim. The version policy lives in cargo.ts.
import { basename, dirname, join, relative, resolve } from "node:path";
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    readdirSync,
    realpathSync,
    rmSync,
    statSync,
    writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";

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

// npm installs the packages of a workspace in the folder of the workspace, so Node looks in every parent.
function installed(folder, name) {
    for (let at = folder; ; at = dirname(at)) {
        const path = join(at, "node_modules", name);
        if (existsSync(path)) {
            return path;
        }
        if (dirname(at) === at) {
            return null;
        }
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
        const dir = installed(folder, "@tsonic/rust/runtime");
        if (dir !== null && existsSync(dep.path) && realpathSync(dir) === realpathSync(dep.path)) {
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
    const start = locked.split("\n" + record + '\nchecksum = "')[1];
    if (!start || !/^[0-9a-f]{64}"\n/.test(start)) {
        throw Error("No cached archive matches Cargo.lock for " + filename);
    }
    const checksum = start.slice(0, 64);
    const files = [];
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
            files.push(file);
        }
    }
    if (!files.length) {
        throw Error("No cached archive matches Cargo.lock for " + filename);
    }
    return { files, checksum };
}

function run(folder, command, args, inspect = false, extra = {}) {
    const env = { ...process.env, ...extra, CARGO_NET_OFFLINE: "true", CARGO_BUILD_JOBS: "1" };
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
const changed = "Dependency inputs changed during documentation inspection";

export function begin() {
    answers.clear();
    graphs.clear();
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

// Cargo metadata unifies all workspace features. The normal tree gives the
// selection for this application, including when its output does not exist.
function selectFeatures(folder, target, graph) {
    const root = localPackage(graph, folder);
    const rows = run(folder, "cargo", [
        "tree",
        "--locked",
        "--offline",
        "--target",
        target,
        "--package",
        root.id,
        "--edges",
        "normal",
        "--prefix",
        "depth",
        "--format",
        "\t{p}\t{f}\t",
    ]);
    const features = new Map();
    let macro = null;
    for (const line of rows.split("\n")) {
        if (!line) {
            continue;
        }
        const [level, label, values] = line.split("\t");
        if (!/^\d+$/.test(level) || values === undefined) {
            throw Error("Invalid Cargo feature row");
        }
        const depth = Number(level);
        if (macro !== null && depth > macro) {
            continue;
        }
        macro = null;
        const name = label.split(" (")[0];
        const candidates = graph.packages.filter(p => p.name + " v" + p.version === name);
        const pkg =
            candidates.length === 1
                ? candidates[0]
                : (candidates.find(p => p.source === null && label.endsWith("(" + dirname(p.manifest_path) + ")")) ??
                  candidates.find(p => p.source?.startsWith("registry+") && label === name));
        if (!pkg) {
            throw Error("Unknown Cargo feature package " + label);
        }
        if (isMacro(pkg)) {
            macro = depth;
        }
        features.set(pkg.id, values ? values.split(",") : []);
    }
    if (!features.has(root.id)) {
        throw Error("Missing Cargo application features");
    }
    for (const node of graph.resolve.nodes) {
        if (!features.has(node.id)) {
            continue;
        }
        node.features = features.get(node.id);
        node.deps = node.deps.filter(edge => features.has(edge.pkg) || edge.dep_kinds.some(k => k.kind !== null));
    }
}

function isMacro(pkg) {
    return pkg.targets.some(target => target.kind.includes("proc-macro"));
}

function metadata(folder, target) {
    const key = JSON.stringify([folder, target]);
    let graph = graphs.get(key);
    if (graph === undefined) {
        const args = ["metadata", "--format-version", "1", "--offline", "--locked", "--filter-platform", target];
        // The clock of the files is finer than this one.
        const start = Date.now() + 1;
        const answer = JSON.parse(run(folder, "cargo", args));
        selectFeatures(folder, target, answer);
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

// The files with settings of Cargo for a folder.
function settings(folder) {
    const places = [cargoHome()];
    for (let dir = folder; ; dir = dirname(dir)) {
        places.push(join(dir, ".cargo"));
        if (dirname(dir) === dir) {
            break;
        }
    }
    return places.flatMap(dir => ["config", "config.toml"].map(name => join(dir, name))).filter(existsSync);
}

// The files that decide the graph of a folder, with their contents: the lock, each manifest outside of the registry, also
// those of packages that no crate uses, and the settings of Cargo.
function graphInputs(folder, graph) {
    const files = [join(graph.workspace_root, "Cargo.lock"), join(graph.workspace_root, "Cargo.toml")]
        .concat(graph.packages.filter(p => p.source === null).map(p => p.manifest_path))
        .concat(settings(folder));
    return [...new Set(files)].map(path => [path, readFileSync(path)]);
}

// The graph is asked once. An inspection may use it only while the files that decided it are the same.
function unchanged(folder, target, graph) {
    const known = graphs.get(JSON.stringify([folder, target]));
    const now = graphInputs(folder, graph);
    if (
        known.inputs.length !== now.length ||
        known.inputs.some(([file, bytes], i) => file !== now[i][0] || !bytes.equals(now[i][1]))
    ) {
        throw Error(changed);
    }
}

// The state and the contents of an input. A write changes the state time, which no program can set.
function observe(path) {
    try {
        const found = statSync(path, { bigint: true });
        const recent = found.ctimeMs + 2000n > BigInt(Date.now());
        const { dev, ino, size, mtimeNs, ctimeNs } = found;
        return { found, recent, state: [dev, ino, size, mtimeNs, ctimeNs].join(" ") };
    } catch (error) {
        if (error.code !== "ENOENT" && error.code !== "ENOTDIR") {
            throw error;
        }
        return { found: null, recent: false, state: absent };
    }
}

const absent = "absent";

// Empty for a file that changed in the last two seconds: a second write could leave the same state.
export function states(paths) {
    return paths.map(path => {
        const { recent, state } = observe(path);
        return recent ? "" : state;
    });
}

export function contents(path) {
    if (!statSync(path).isDirectory()) {
        return readFileSync(path);
    }
    const names = readdirSync(path, { encoding: "buffer" }).sort(Buffer.compare);
    return Buffer.concat(names.flatMap((name, i) => (i === 0 ? [name] : [Buffer.from([0]), name])));
}

export function variable(name) {
    const value = process.env[name];
    return value === undefined ? [] : [value];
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

// The part of the locked graph that a package reaches without its development dependencies.
function below(graph, id) {
    const rows = new Map();
    function visit(id) {
        if (rows.has(id)) {
            return;
        }
        const node = graph.resolve.nodes.find(n => n.id === id);
        const deps = node.deps
            .map(d => [d.name, d.pkg, d.dep_kinds.filter(k => k.kind !== "dev").map(k => [k.kind, k.target])])
            .filter(([, , kinds]) => kinds.length)
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
        rows.set(id, [id, node.features, deps]);
        deps.forEach(([, pkg]) => visit(pkg));
    }
    visit(id);
    return [...rows.values()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

// What Cargo and Rustdoc read apart from the graph and the files of the packages.
function environment() {
    return Object.entries(process.env)
        .filter(([key]) => /^(CARGO|RUST|HOST|TARGET)/.test(key))
        .sort();
}

function configuration(folder, graph) {
    const files = settings(folder);
    const workspace = join(graph.workspace_root, "Cargo.toml");
    if (readFileSync(workspace, "utf8").includes("profile")) {
        files.push(workspace);
    }
    return files;
}

const signatures = ["-Z", "unstable-options", "--document-private-items", "--document-hidden-items"];
const printed = ["--output-format", "json"];

// Cargo decides which build products in the shared folder of the project are fresh. It runs in the root of the inspected
// project, and Rustdoc writes to a folder of its own.
function cargoOptions(project, target, work) {
    const build = join(project, "target/tsonic/read/build");
    const shared = /[{}]/.test(build) ? [] : ["--config", "build.build-dir=" + JSON.stringify(build)];
    return [
        ...shared,
        "--locked",
        "--offline",
        "--target",
        target,
        "--target-dir",
        work,
        "--message-format",
        "json-render-diagnostics",
    ];
}

function rustdocFlags() {
    const encoded = process.env.CARGO_ENCODED_RUSTDOCFLAGS;
    if (encoded !== undefined) {
        return encoded ? encoded.split("\x1f") : [];
    }
    return (process.env.RUSTDOCFLAGS ?? "").split(/\s+/).filter(Boolean);
}

// Relative names in the answers for a package of the workspace start at its root, others at the package.
function base(graph, pkg) {
    const folder = dirname(pkg.manifest_path);
    const inside = pkg.source === null && !relative(graph.workspace_root, folder).startsWith("..");
    return inside ? graph.workspace_root : folder;
}

// The dependency file of a product stands beside it: for a library without its prefix, for a build script, which has a
// folder of its own, under the name that the compiler gave it.
function dependencyFile(file, script) {
    const folder = dirname(file);
    if (script) {
        const name = readdirSync(folder).find(entry => /^build_script_.*\.d$/.test(entry));
        return name === undefined ? undefined : join(folder, name);
    }
    const name = basename(file).replace(/\.[^.]*$/, "");
    return [name, name.replace(/^lib/, "")].map(stem => join(folder, stem + ".d")).find(existsSync);
}

function productInputs(graph, messages) {
    const rows = [];
    for (const line of messages.split("\n").filter(text => text.startsWith("{"))) {
        const row = JSON.parse(line);
        const pkg = graph.packages.find(p => p.id === row.package_id);
        if (pkg === undefined) {
            continue;
        }
        const folder = dirname(pkg.manifest_path);
        rows.push("file", pkg.manifest_path, "");
        if (row.reason === "build-script-executed") {
            rows.push("script", join(dirname(row.out_dir), "output"), folder);
        } else if (row.reason === "compiler-artifact") {
            for (const file of row.filenames) {
                const found = dependencyFile(file, row.target.kind.includes("custom-build"));
                if (found !== undefined) {
                    rows.push("products", found, base(graph, pkg));
                }
            }
        }
    }
    return rows;
}

function crate(folder, alias, producer) {
    const compiler = report(folder);
    const target = targetOf(compiler);
    const graph = metadata(folder, target);
    unchanged(folder, target, graph);
    const { pkg, lib, features } = resolveEdge(graph, producer, alias);
    const member = graph.workspace_members.includes(pkg.id) ? featureArgs(features) : [];
    const options = ["--package", pkg.id, "--lib", ...member];
    const doc = (work, output) =>
        run(
            folder,
            "cargo",
            ["rustdoc", ...cargoOptions(folder, target, work), ...options, "--", ...signatures, ...output],
            true,
        );
    const own = dirname(pkg.manifest_path);
    return {
        question: ["crate", compiler, target, options, lib.name, below(graph, pkg.id), environment()],
        settings: configuration(folder, graph),
        place: [pkg.name, pkg.version, JSON.stringify([pkg.source ?? own, features, target])],
        used: graph.packages.filter(p => p.name === pkg.name).map(p => p.version),
        identity: pkg.id,
        crate: [pkg.name, pkg.version, own],
        base: base(graph, pkg),
        lock: join(graph.workspace_root, "Cargo.lock"),
        work: join(folder, "target/tsonic/read"),
        inputs(work) {
            const depended = join(work, "own.d");
            const messages = doc(work, ["--emit=dep-info=" + depended]);
            const rows = ["dependencies", readFileSync(depended, "utf8"), base(graph, pkg)];
            if (pkg.source?.startsWith("registry+")) {
                const locked = readFileSync(join(graph.workspace_root, "Cargo.lock"), "utf8");
                const { files, checksum } = archive(pkg, locked, [cargoHome()]);
                for (const file of files) {
                    rows.push("archive", file, checksum);
                }
            }
            return [...rows, ...productInputs(graph, messages)];
        },
        text(work) {
            doc(work, printed);
            // The graph needs no second question while the files that decided it are the same.
            unchanged(folder, target, graph);
            return readFileSync(join(work, target, "doc", lib.name + ".json"), "utf8");
        },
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

function sources(folder) {
    return readdirSync(folder, { withFileTypes: true, recursive: true })
        .filter(entry => entry.isFile())
        .map(entry => join(entry.parentPath, entry.name))
        .sort();
}

function standard(folder, name) {
    const compiler = ask(folder, compilerCommand(), ["-vV"]);
    const target = targetOf(compiler);
    const release = /^release: (.+)$/m.exec(compiler)[1];
    return {
        question: ["standard", name, compiler, target],
        place: [name, release, target],
        used: [release],
        identity: name,
        crate: [name, release, ""],
        base: "/",
        lock: "",
        work: join(folder, "target/tsonic/read"),
        // Rustdoc needs as long for a dependency file as for the document. All sources of the library count instead.
        inputs() {
            const { root, file, source } = toolchain(folder, compiler, name, target);
            if (file) {
                return ["file", file, ""];
            }
            const lib = join(root, "lib/rustlib", target, "lib");
            const compiled = readdirSync(lib).filter(entry => entry.endsWith(".rmeta"));
            return [...compiled.sort().map(entry => join(lib, entry)), ...sources(source)].flatMap(path => [
                "file",
                path,
                "",
            ]);
        },
        text(work) {
            const { root, file, source } = toolchain(folder, compiler, name, target);
            if (file) {
                return readFileSync(file, "utf8");
            }
            const args = [join(source, name, "src/lib.rs"), "--sysroot", root, "--crate-name", name, "--edition=2024"];
            args.push("--target", target, "-Z", "unstable-options", "-o", work, ...rustdocFlags(), ...printed);
            if (name === "std") {
                args.push("-Zcrate-attr=feature(rustc_private)", "--cfg", "backtrace_in_libstd");
                for (const dep of ["alloc", "cfg_if", "hashbrown", "std_detect", "rustc_demangle"]) {
                    args.push("--extern", dep);
                }
            }
            run(folder, join(root, "bin/rustdoc"), args, true, { STD_ENV_ARCH: target.split("-")[0] });
            return readFileSync(join(work, name + ".json"), "utf8");
        },
    };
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

// One inspection: a crate of the standard library, a crate of the graph or the native files of the application.
function selected(folder, alias, producer, modules) {
    if (modules.length) {
        return native(folder, modules);
    }
    return isStandard(alias) ? standard(folder, alias) : crate(folder, alias, producer);
}

function isStandard(alias) {
    return ["std", "alloc", "core"].includes(alias);
}

function answer(folder, alias, producer, modules, action) {
    try {
        return ["", ...action(selected(realpathSync(folder), alias, producer, modules))];
    } catch (error) {
        const message = String(error.stderr || error.message);
        const help = "\nCheck Cargo.toml and run cargo fetch for missing locked dependencies.";
        return [modules.length || isStandard(alias) ? message : message + help];
    }
}

// The question of the document, its place, the identity of the crate, the folder for relative names, the lock and
// the versions that the project uses.
export function request(folder, alias, producer, modules) {
    return answer(folder, alias, producer, modules, found => [
        JSON.stringify(found.question),
        ...found.place,
        found.identity,
        ...found.crate,
        found.base,
        found.lock,
        String(found.settings?.length ?? 0),
        ...(found.settings ?? []),
        ...found.used,
    ]);
}

// Rows of a kind, a value and the folder for relative names.
export function inputs(folder, alias, producer, modules) {
    return answer(folder, alias, producer, modules, found => workspace(found.work, "inspection-", found.inputs));
}

export function documentation(folder, alias, producer, modules) {
    return answer(folder, alias, producer, modules, found =>
        flatten(JSON.parse(workspace(found.work, "inspection-", found.text))),
    );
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

// Cargo resolves all replacements and target conditions in the original workspace.
function edges(graph, pkg) {
    const owner = graph.resolve.nodes.find(n => n.id === pkg.id);
    return owner.deps.filter(d => d.dep_kinds.some(k => k.kind === null)).map(d => [d.name, d.pkg]);
}

function products(folder, graph, direct, options) {
    const groups = new Map();
    for (const id of new Set(direct.map(([, pkg]) => pkg))) {
        const pkg = graph.packages.find(p => p.id === id);
        const command = isMacro(pkg) ? "build" : "check";
        const member = graph.workspace_members.includes(id);
        const key = command + (member ? "-member" : "");
        if (!groups.has(key)) {
            groups.set(key, { command, member, ids: [], features: [] });
        }
        const group = groups.get(key);
        group.ids.push("--package", id);
        if (member) {
            for (const feature of graph.resolve.nodes.find(n => n.id === id).features) {
                group.features.push(pkg.name + "/" + feature);
            }
        }
    }
    const messages = [];
    for (const { command, member, ids, features } of groups.values()) {
        messages.push(
            run(folder, "cargo", [command, ...options, "--lib", ...ids, ...(member ? featureArgs(features) : [])]),
        );
    }
    return messages.join("\n");
}

function externs(graph, direct, messages) {
    const products = new Map();
    const folders = new Set();
    for (const line of messages.split("\n").filter(text => text.startsWith("{"))) {
        const row = JSON.parse(line);
        if (row.reason !== "compiler-artifact") {
            continue;
        }
        const macro = row.target.kind.includes("proc-macro");
        const file = row.filenames.find(path => (macro ? /\.(so|dylib|dll)$/.test(path) : path.endsWith(".rmeta")));
        if (!file) {
            continue;
        }
        folders.add(dirname(file));
        const node = graph.resolve.nodes.find(n => n.id === row.package_id);
        if (node && JSON.stringify([...row.features].sort()) === JSON.stringify([...node.features].sort())) {
            products.set(node.id, file);
        }
    }
    const args = [];
    for (const [name, id] of direct) {
        const file = products.get(id);
        if (!file) {
            throw Error("Cargo did not build the locked dependency " + name);
        }
        args.push("--extern", name + "=" + file);
    }
    for (const folder of folders) {
        args.push("-L", "dependency=" + folder);
    }
    return args;
}

// The direct Rustdoc process gets the package facts Cargo normally exports at compile time.
function packageEnvironment(pkg) {
    const [release] = pkg.version.split("+");
    const [core, ...pre] = release.split("-");
    const [major, minor, patch] = core.split(".");
    const result = {
        CARGO_CRATE_NAME: "tsonic_probe",
        CARGO_MANIFEST_PATH: pkg.manifest_path,
        CARGO_MANIFEST_DIR: dirname(pkg.manifest_path),
        CARGO_PKG_AUTHORS: pkg.authors.join(":"),
        CARGO_PKG_VERSION_MAJOR: major,
        CARGO_PKG_VERSION_MINOR: minor,
        CARGO_PKG_VERSION_PATCH: patch,
        CARGO_PKG_VERSION_PRE: pre.join("-"),
    };
    for (const key of [
        "name",
        "version",
        "description",
        "homepage",
        "repository",
        "license",
        "license_file",
        "readme",
        "rust_version",
    ]) {
        result["CARGO_PKG_" + key.toUpperCase()] = pkg[key] ?? "";
    }
    return result;
}

function native(folder, modules) {
    const compiler = report(folder);
    const target = targetOf(compiler);
    const graph = metadata(folder, target);
    unchanged(folder, target, graph);
    const pkg = localPackage(graph, folder);
    const lines = [];
    for (let i = 0; i < modules.length; i += 2) {
        const name = modules[i];
        const path = realpathSync(resolve(folder, modules[i + 1]));
        if (!/^[a-zA-Z_][a-zA-Z_0-9]*$/.test(name) || !path.endsWith(".rs") || /[\x00-\x1f]/.test(path)) {
            throw Error("Invalid native module " + name);
        }
        lines.push("#[path = " + JSON.stringify(path) + "] pub mod " + name + ";");
    }
    const direct = edges(graph, pkg);
    const features = graph.resolve.nodes.find(n => n.id === pkg.id).features;
    function doc(work, output) {
        const lib = join(work, "lib.rs");
        writeFileSync(lib, lines.join("\n"));
        const messages = products(folder, graph, direct, cargoOptions(folder, target, work));
        run(
            folder,
            "rustdoc",
            [
                lib,
                "--crate-type",
                "lib",
                "--crate-name",
                "tsonic_probe",
                "--edition",
                pkg.edition,
                "--target",
                target,
                "-o",
                work,
                ...features.flatMap(feature => ["--cfg", "feature=" + JSON.stringify(feature)]),
                ...externs(graph, direct, messages),
                ...rustdocFlags(),
                ...signatures,
                ...output,
            ],
            true,
            packageEnvironment(pkg),
        );
        return messages;
    }
    return {
        question: ["native", compiler, target, pkg.edition, direct, lines, below(graph, pkg.id), environment()],
        settings: configuration(folder, graph),
        place: [pkg.name + "+native", pkg.version, JSON.stringify([folder, target])],
        used: [pkg.version],
        identity: pkg.id,
        crate: ["", "", ""],
        base: folder,
        lock: join(graph.workspace_root, "Cargo.lock"),
        work: join(folder, "target/tsonic/read"),
        inputs(work) {
            const depended = join(work, "own.d");
            const messages = doc(work, ["--emit=dep-info=" + depended]);
            const rows = ["dependencies", readFileSync(depended, "utf8"), folder];
            return [...rows, "file", pkg.manifest_path, "", ...productInputs(graph, messages)];
        },
        text(work) {
            doc(work, printed);
            unchanged(folder, target, graph);
            return readFileSync(join(work, "tsonic_probe.json"), "utf8");
        },
    };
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
