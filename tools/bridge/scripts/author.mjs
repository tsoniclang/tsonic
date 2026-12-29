import { lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { generateDetached } from "./generate.mjs";
import { stageLibraries } from "./archive.mjs";

function child(root, relative) {
    const segments = relative.split("/");
    if (
        segments.some(
            word => word === "" || word === "." || word === ".." || word.includes("\\") || word.includes("\0"),
        )
    ) {
        throw Error("Invalid staging path " + relative);
    }
    return join(root, ...segments);
}

function file(root, relative) {
    const path = child(root, relative);
    if (realpathSync(path) !== path || !lstatSync(path).isFile()) {
        throw Error("Expected a regular input " + relative);
    }
    return readFileSync(path);
}

function json(root, path) {
    return JSON.parse(file(root, path).toString("utf8"));
}

export function sourceModules(author, sources = {}) {
    return new Map(Object.entries(sources).map(([name, path]) => [name, file(author, path)]));
}

function write(root, path, bytes) {
    const output = child(root, path);
    mkdirSync(dirname(output), { recursive: true });
    writeFileSync(output, bytes, { flag: "wx" });
}

function include(files, path, bytes) {
    if (files.has(path)) {
        throw Error("Repeated staging file " + path);
    }
    files.set(path, bytes);
}

function dependency(files, path, source, fault) {
    const root = realpathSync(source);
    for (const entry of readdirSync(root, { recursive: true })) {
        const status = lstatSync(child(root, entry));
        if (status.isDirectory()) {
            continue;
        }
        const content = entry === "fault.rs" && fault ? fault : file(root, entry);
        include(files, path + "/" + entry, content);
    }
}

function supplier(author, output, manifest, generated) {
    const files = new Map();
    const source = child(author, output);
    const entry = manifest.start;
    const modules = manifest.files;
    if (!Array.isArray(modules) || !modules.includes(entry) || new Set(modules).size !== modules.length) {
        throw Error("Incomplete or repeated Rust file selection");
    }
    let fault = null;
    for (const module of modules) {
        let text = file(source, module);
        if (module === "fault.rs") {
            fault = text;
            continue;
        }
        if (module === entry) {
            text = Buffer.concat([text, Buffer.from('\n#[path = "bridge/host.rs"] mod ts0_bridge;\n')]);
        }
        include(files, output + "/" + module, text);
    }
    if (generated.facts.restore && !fault) {
        throw Error("Missing selected failure module");
    }
    for (const [path, contents] of generated.files) {
        if (path.startsWith("rust/")) {
            include(files, output + "/bridge/" + path.slice(5), contents);
        }
    }
    for (const name of ["Cargo.toml", "Cargo.lock"]) {
        include(files, name, file(author, name));
    }
    return { files, fault };
}

// Build preparation is separate from the author's explicit Cargo invocation.
export function prepareLibrary(directory, destination, settings) {
    const author = realpathSync(directory);
    const root = resolve(destination);
    const {
        output = "out/rust",
        runtime = "node_modules/@tsonic/rust/runtime",
        dependencies = [],
        ...options
    } = settings;
    const pkg = json(author, "package.json");
    const manifest = json(author, output + "/manifest.json");
    const graph = json(author, output + "/host-graph.json");
    if (manifest.target !== "rust") {
        throw Error("Expected the Rust writer manifest");
    }
    const result = generateDetached(graph, manifest, {
        ...options,
        sources: sourceModules(author, options.sources),
        instance: "project",
        identity: pkg.name,
        version: pkg.version,
    });
    if (result.issues.length || options.development) {
        throw Error("Cannot pack a development selection");
    }
    const { files, fault } = supplier(author, output, manifest, result);
    dependency(files, runtime, child(author, runtime), fault);
    if (!files.has(runtime + "/Cargo.toml") || (fault && !files.has(runtime + "/fault.rs"))) {
        throw Error("Incomplete staged runtime");
    }
    for (const path of dependencies) {
        dependency(files, path, child(author, path), null);
    }
    for (const path of files.keys()) {
        child(root, path);
    }
    mkdirSync(root);
    const project = realpathSync(root) + "/project";
    for (const [path, contents] of files) {
        write(project, path, contents);
    }
    return { root, project, entry: child(project, output + "/" + manifest.start), result };
}

function artifacts(build, messages) {
    const manifest = join(build.project, "Cargo.toml");
    const rows = messages
        .split("\n")
        .filter(line => line.startsWith("{"))
        .map(line => JSON.parse(line));
    const done = rows.filter(row => row.reason === "build-finished");
    if (done.length !== 1 || !done[0].success || rows.at(-1) !== done[0]) {
        throw Error("Expected one completed build");
    }
    const targets = rows.filter(
        row =>
            row.reason === "compiler-artifact" &&
            row.manifest_path === manifest &&
            row.target.src_path === build.entry &&
            !row.profile.test,
    );
    const [selected] = targets;
    if (targets.length !== 1 || !["staticlib", "cdylib"].every(kind => selected.target.crate_types.includes(kind))) {
        throw Error("Expected one static and dynamic library target");
    }
    function artifact(ext) {
        const files = selected.filenames.filter(path => path.endsWith(ext));
        if (files.length !== 1 || realpathSync(files[0]) !== files[0] || !lstatSync(files[0]).isFile()) {
            throw Error("Missing or ambiguous " + ext + " file");
        }
        return files[0];
    }
    return { archive: artifact(".a"), shared: artifact(process.platform === "darwin" ? ".dylib" : ".so") };
}

export function stageSystem(build, messages) {
    const compiled = artifacts(build, messages);
    const result = stageLibraries(build.result, compiled, build.root);
    for (const [path, contents] of build.result.shared) {
        write(build.root, "package/" + path, contents);
    }
    return { ...result, directory: join(build.root, "package") };
}

export function packLibrary(build, messages, otherSystems = {}) {
    const product = stageSystem(build, messages);
    for (const [system, archive] of Object.entries(build.result.facts.archives)) {
        if (archive === product.archive) {
            continue;
        }
        const other = otherSystems[system];
        if (!other) {
            throw Error("Missing staged system " + system);
        }
        const source = realpathSync(other);
        for (const [path, contents] of build.result.shared) {
            if (!file(source, path).equals(Buffer.from(contents))) {
                throw Error("Mismatched staged source " + path);
            }
        }
        const companion = archive.slice(0, -2) + (system === "macos" ? ".dylib" : ".so");
        for (const path of [archive, companion]) {
            write(product.directory, path, file(source, path));
        }
    }
    return product;
}
