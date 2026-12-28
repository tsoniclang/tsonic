import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { consumer, forwards, functions, provided, usesPlatform } from "./demand-source.mjs";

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

function evidence(root, row, module, name) {
    const { demand } = row;
    if (typeof demand === "string") {
        const slash = demand.indexOf("/");
        const pkg = demand.slice(0, slash);
        const [file, binding, ...rest] = demand.slice(slash + 1).split("#");
        if (!roots.has(pkg) || !binding || rest.length) return false;
        const base = join(root, pkg);
        if (!consumer(source(base, file), binding, module, name, row.via)) return false;
        if (row.via === undefined) return true;
        if (typeof row.via !== "string" || !/^(?:\.\/|(?:\.\.\/)+)(?:[\w-]+\/)*[\w-]+$/.test(row.via)) return false;
        const directory = dirname(file);
        const climbs = row.via.split("/").filter(part => part === "..").length;
        if (climbs >= directory.split("/").length) return false;
        const stem = join(directory, row.via);
        for (const target of requiredPlatforms(row)) {
            const selected = stem + "." + target.slice("platform-".length) + ".ts";
            const entry = lstatSync(join(base, selected), { throwIfNoEntry: false });
            const path = entry ? selected : stem + ".ts";
            if (!forwards(source(base, path), module, name)) return false;
        }
        return true;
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
    if (name.endsWith(".constructor")) {
        if (row.receiver !== undefined || row.result !== name.slice(0, -".constructor".length)) {
            throw new Error("Expected a new instance of the declared class");
        }
    } else if (name.includes(".")) {
        const receiver = row.receiver;
        if (!receiver || receiver.type?.split("<")[0] !== name.split(".")[0] ||
            !["read", "owned", "mut"].includes(receiver.mode) || typeof receiver.escapes !== "boolean") {
            throw new Error("Incomplete method receiver");
        }
    }
    if (!evidence(root, row, module, name)) throw new Error("No consuming call");
}

export function requiredPlatforms(row) {
    if (!Object.hasOwn(row, "targets")) return platforms;
    const names = row.targets;
    if (!Array.isArray(names) || names.length === 0 || new Set(names).size !== names.length ||
        names.some(name => typeof name !== "string" || !platforms.includes("platform-" + name))) {
        throw new Error("Invalid contract targets");
    }
    return names.map(name => "platform-" + name);
}

function contracts(root, errors) {
    const folder = join(root, "common/contracts");
    const requested = new Map();
    for (const file of files(folder, ".json")) {
        const module = relative(folder, file).slice(0, -5);
        const table = JSON.parse(readFileSync(file, "utf8"));
        const rows = Object.entries(table);
        if (!rows.length) errors.push("Empty contract " + module);
        for (const [name, item] of rows) {
            const key = module + "#" + name;
            try {
                contract(root, module, name, item);
                requested.set(key, requiredPlatforms(item));
            } catch (error) {
                errors.push(key + " " + error.message);
            }
        }
    }
    return requested;
}

function suppliers(root) {
    const supplied = new Set();
    for (const pkg of platforms) {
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
            for (const id of functions(pkg, module, readFileSync(path, "utf8"))) supplied.add(id);
        }
    }
    return supplied;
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
            if (usesPlatform(readFileSync(file, "utf8"))) errors.push(relative(root, file) + " imports platform directly");
        }
    }
    const requested = contracts(root, errors);
    const supplied = suppliers(root);
    const pending = [];
    for (const pkg of required) {
        if (!platforms.includes(pkg)) throw new Error("Unknown target " + pkg);
    }
    for (const [key, targets] of requested) {
        for (const pkg of required) {
            if (!targets.includes(pkg)) continue;
            if (!supplied.has(pkg + "/" + key)) pending.push(pkg + "/" + key);
        }
    }
    if (required.length) errors.push(...pending.map(id => "Missing supplier " + id));
    if (errors.length) throw new Error(errors.sort().join("\n"));
    return { requested: requested.size, supplied: supplied.size, pending };
}
