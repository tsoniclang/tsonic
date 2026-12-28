import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { consumer, functions, provided, usesPlatform } from "./demand-source.mjs";

const platforms = ["platform-js", "platform-csharp", "platform-mojo", "platform-rust"];
const roots = new Set(["common", "json", "memory", "simd", "pointers", "gpu"]);
const compilers = new Set(["tsonic", "tsonic-csharp", "tsonic-mojo", "tsonic-rust", "tsonic-js"]);

function files(folder, extension) {
    if (!existsSync(folder)) return [];
    const found = [];
    for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
        const path = join(entry.parentPath, entry.name);
        if (entry.isSymbolicLink()) throw new Error("Source link " + path);
        if (entry.isFile() && path.endsWith(extension)) found.push(path);
    }
    return found.sort();
}

function source(root, path) {
    if (!/^src\/(?:[\w.-]+\/)*[\w.-]+\.ts$/.test(path) || path.split("/").includes("..")) {
        throw new Error("Demand must name a production source under src");
    }
    const absolute = realpathSync(join(root, path));
    if (absolute !== join(realpathSync(root), path)) throw new Error("Indirect demand path " + path);
    return readFileSync(absolute, "utf8");
}

function evidence(root, demand, module, name) {
    if (typeof demand === "string") {
        const slash = demand.indexOf("/");
        const pkg = demand.slice(0, slash);
        const [file, binding, ...rest] = demand.slice(slash + 1).split("#");
        if (!roots.has(pkg) || !binding || rest.length) return false;
        return consumer(source(join(root, pkg), file), binding, module, name);
    }
    if (!demand || !compilers.has(demand.compiler) || !demand.binding) return false;
    const env = demand.compiler.replaceAll("-", "_").toUpperCase() + "_ROOT";
    const checkout = resolve(process.env[env] ?? join(root, "..", demand.compiler));
    return provided(source(checkout, demand.source), demand.binding, module, name);
}

function contract(root, module, name, row) {
    if (!row || typeof row !== "object" || Array.isArray(row)) throw new Error("Invalid operation");
    if (typeof row.reason !== "string" || !row.reason.trim()) throw new Error("No reason");
    if (!Array.isArray(row.inputs) || row.inputs.length > 5 || !row.result ||
        typeof row.fails !== "boolean" || typeof row.reenters !== "boolean" || !row.thread || !row.requires) {
        throw new Error("Incomplete boundary facts");
    }
    for (const arg of row.inputs) {
        if (!arg.name || !arg.type || !["owned", "read", "mut"].includes(arg.mode) || typeof arg.escapes !== "boolean") {
            throw new Error("Incomplete input facts");
        }
    }
    if (!evidence(root, row.demand, module, name)) throw new Error("No consuming call");
}

function contracts(root, errors) {
    const folder = join(root, "common/contracts");
    const requested = new Set();
    for (const file of files(folder, ".json")) {
        const module = relative(folder, file).slice(0, -5);
        const table = JSON.parse(readFileSync(file, "utf8"));
        const rows = Object.entries(table);
        if (!rows.length) errors.push("Empty contract " + module);
        for (const [name, item] of rows) {
            const key = module + "#" + name;
            try {
                contract(root, module, name, item);
                requested.add(key);
            } catch (error) {
                errors.push(key + " " + error.message);
            }
        }
    }
    return requested;
}

function suppliers(root) {
    const graph = new Map();
    for (const pkg of [...platforms, "host"]) {
        const manifest = join(root, pkg, "package.json");
        if (existsSync(manifest)) {
            const data = JSON.parse(readFileSync(manifest, "utf8"));
            for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
                if (Object.hasOwn(data[field] ?? {}, "@tsonic/common")) throw new Error(pkg + " cannot depend on common");
            }
        }
        const directory = join(root, pkg, "src");
        for (const path of files(directory, ".ts")) {
            const module = relative(directory, path).slice(0, -3);
            for (const row of functions(pkg, module, readFileSync(path, "utf8"))) {
                if (graph.has(row.id)) throw new Error("Ambiguous supplier " + row.id);
                graph.set(row.id, row);
            }
        }
    }
    return graph;
}

function reachable(graph, requested) {
    const live = new Set();
    const pending = [];
    for (const row of graph.values()) {
        if (row.exported && !row.id.startsWith("host/") && requested.has(row.key)) pending.push(row.id);
    }
    while (pending.length) {
        const id = pending.pop();
        if (live.has(id) || !graph.has(id)) continue;
        live.add(id);
        for (const edge of graph.get(id).edges) pending.push(edge);
    }
    return live;
}

export function checkDemand(root, required = []) {
    const errors = [];
    for (const pkg of ["node-native", "globals-native"]) {
        const manifest = join(root, pkg, "package.json");
        if (existsSync(manifest)) {
            const data = JSON.parse(readFileSync(manifest, "utf8"));
            for (const name of Object.keys(data.dependencies ?? {})) {
                if (name.startsWith("@tsonic/platform-")) errors.push(pkg + " depends directly on " + name);
            }
        }
        const source = join(root, pkg, "src");
        for (const file of files(source, ".ts")) {
            const name = relative(source, file).slice(0, -3).split("/")[0];
            if (name === "crypto" || (pkg === "globals-native" && name === "intl")) continue;
            if (usesPlatform(readFileSync(file, "utf8"))) errors.push(relative(root, file) + " imports platform directly");
        }
    }
    const requested = contracts(root, errors);
    const graph = suppliers(root);
    const live = reachable(graph, requested);
    for (const id of graph.keys()) if (!live.has(id)) errors.push("Unused supplier " + id);
    const pending = [];
    for (const id of live) {
        for (const edge of graph.get(id).edges) {
            if (edge.startsWith("host/") && !graph.has(edge)) pending.push(edge);
        }
    }
    for (const key of requested) {
        for (const pkg of required) {
            if (!platforms.includes(pkg)) throw new Error("Unknown target " + pkg);
            if (!live.has(pkg + "/" + key)) pending.push(pkg + "/" + key);
        }
    }
    if (required.length) errors.push(...pending.map(id => "Missing supplier " + id));
    if (errors.length) throw new Error(errors.sort().join("\n"));
    return { requested: requested.size, reached: live.size, pending };
}
