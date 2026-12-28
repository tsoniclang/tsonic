import { readFileSync, readdirSync } from "node:fs";
import { checkedOperations, checkedShape } from "../dist/index.js";

export const prefix = "tsonic_host_v2_";
export const take = prefix + "take";
export const release = prefix + "release";

function order(a, b) {
    return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

function contracts(root) {
    const rows = [];
    for (const file of readdirSync(root, { recursive: true }).sort(order)) {
        if (!file.endsWith(".json")) continue;
        const table = JSON.parse(readFileSync(new URL(file, root), "utf8"));
        const parts = file.slice(0, -5).split("/");
        for (const name of Object.keys(table).sort(order)) {
            rows.push({ parts, name, rule: table[name], key: [...parts, name].join(".") });
        }
    }
    return rows;
}

export function checkedGraph(program) {
    const graph = new Map();
    const active = new Set();
    function read(id, path) {
        if (active.has(id)) throw Error(path + " has recursive content");
        if (graph.has(id)) return graph.get(id);
        const shape = checkedShape(program, id);
        if (shape.open) throw Error(path + " is open");
        active.add(id);
        try {
            const parts = shape.parts.map((item, index) => ({
                ...item, shape: read(item.type, path + "." + (item.name || index))
            }));
            const complete = { ...shape, parts };
            graph.set(id, complete);
            return complete;
        } finally {
            active.delete(id);
        }
    }
    return read;
}

function index(rows, source) {
    const found = new Map();
    for (const row of rows) {
        // A root registered by file retains its relative source name. A named root
        // already carries the public dotted module. Both denote the same contract.
        const module = row.module.endsWith(".ts") ? row.module.slice(0, -3).replaceAll("/", ".") : row.module;
        const key = module + "." + row.name;
        if (found.has(key)) throw Error("Duplicate " + source + " for " + key);
        found.set(key, row);
    }
    return found;
}

function requireBinding(entry, binding, rule) {
    if (!entry || !binding) throw Error("missing checked supplier or emitted binding");
    if (entry.receiver || binding.task || binding.waits) throw Error("receiver or executor boundary");
    if (!binding.symbol.split("::").every(part => /^(?:r#)?[\p{ID_Start}_]\p{ID_Continue}*$/u.test(part))) {
        throw Error("invalid emitted symbol");
    }
    if (entry.inputs.length !== rule.inputs.length || entry.inputs.length !== binding.types.length) {
        throw Error("different argument count");
    }
    if (entry.fails !== binding.fails || (binding.fails && !rule.fails)) throw Error("incompatible failure effect");
}

function checkLabel(shape, spelling, path) {
    if (shape.label.replaceAll(" ", "") !== spelling.replaceAll(" ", "")) {
        throw Error(path + " expects " + spelling + ", found " + shape.label);
    }
}

function describe(row, entry, binding, read) {
    const { parts, name, rule, key } = row;
    requireBinding(entry, binding, rule);
    const inputs = entry.inputs.map((part, i) => {
        const own = rule.inputs[i];
        if (part.mode !== own.mode || own.escapes !== false) throw Error(own.name + " incompatible loan");
        if (part.mode === "mut" && !own.writes) throw Error(own.name + " needs an explicit write commitment");
        const shape = read(part.type, own.name);
        checkLabel(shape, own.type, own.name);
        return { shape, name: own.name, mode: part.mode, writes: own.writes, rust: binding.types[i] };
    });
    if (entry.result.mode !== "owned") throw Error("borrowing result");
    const result = read(entry.result.type, "result");
    checkLabel(result, rule.result, "result");
    const symbol = prefix + [...parts, name].map(word => Buffer.byteLength(word) + "_" + word).join("");
    return { key, parts, name, symbol, inputs, result, fallible: rule.fails, fails: binding.fails, call: "crate::" + binding.symbol };
}

export function plan(program, manifest, options, lower) {
    if (manifest.start) throw Error("Expected a Rust library");
    const entries = index(checkedOperations(program), "program entry");
    const bindings = index(manifest.exports, "Rust export");
    const read = checkedGraph(program);
    const operations = [], issues = [], local = [];
    const root = options.contracts ?? new URL("../../common/contracts/", import.meta.url);
    for (const row of contracts(root)) {
        const { key, rule } = row;
        if (rule.owner === "executor" || rule.typeParameters?.length || rule.inputs.some(arg => arg.escapes)) {
            local.push(key);
            continue;
        }
        try {
            const item = describe(row, entries.get(key), bindings.get(key), read);
            if ([item.result, ...item.inputs.map(part => part.shape)].some(isLocal)) local.push(key);
            else operations.push(lower(item));
        } catch (error) {
            issues.push(key + " " + error.message);
        }
    }
    if (!options.development && issues.length) throw Error(issues.join("\n"));
    return { operations, issues, local };
}

function isLocal(shape) {
    return ["callback", "task"].includes(shape.family) || shape.parts.some(part => isLocal(part.shape));
}
