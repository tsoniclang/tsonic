import { resourceTypes } from "./resources.mjs";
import { requireModule } from "./modules.mjs";

function moduleName(name) {
    return name.endsWith(".ts") ? name.slice(0, -3).replaceAll("/", ".") : name;
}

export function detachedSource(detached) {
    const shapes = new Map();
    for (const item of detached.shapes) {
        if (!Number.isSafeInteger(item.id) || item.id < 0 || shapes.has(item.id)) {
            throw Error("Invalid detached shape id");
        }
        shapes.set(item.id, item);
    }
    return {
        operations: detached.operations,
        aliases: detached.aliases ?? [],
        failurePlan: detached.failurePlan,
        shape: id => shapes.get(id),
    };
}

function order(a, b) {
    return Buffer.compare(Buffer.from(a), Buffer.from(b));
}

function checkedGraph(source, instance) {
    const aliases = new Map();
    for (const alias of source.aliases) {
        if (instance !== null && alias.instance !== instance) {
            continue;
        }
        if (!aliases.has(alias.type)) {
            aliases.set(alias.type, []);
        }
        aliases.get(alias.type).push({ module: moduleName(alias.module), name: alias.name });
    }
    const graph = new Map();
    const active = new Set();
    function read(id, path) {
        if (active.has(id)) {
            throw Error(path + " has recursive content");
        }
        if (graph.has(id)) {
            return graph.get(id);
        }
        const shape = source.shape(id);
        if (!shape || shape.id !== id) {
            throw Error(path + " missing checked shape " + id);
        }
        if (shape.open) {
            throw Error(path + " is open");
        }
        active.add(id);
        try {
            const parts = (shape.family === "nominal" && source.opaque?.has(id) ? [] : shape.parts).map(
                (item, index) => ({
                    ...item,
                    shape: read(item.type, path + "." + (item.name || index)),
                }),
            );
            const complete = { ...shape, parts, aliases: aliases.get(id) ?? [] };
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
        const module = moduleName(row.module);
        const key = module + "." + row.name;
        if (found.has(key)) {
            throw Error("Duplicate " + source + " for " + key);
        }
        found.set(key, row);
    }
    return found;
}

function requireBinding(entry, binding) {
    if (!entry) {
        throw Error("missing checked supplier");
    }
    if (entry.receiver || binding.task || binding.waits) {
        throw Error("receiver or executor boundary");
    }
    if (!binding.symbol.split("::").every(part => /^(?:r#)?[\p{ID_Start}_]\p{ID_Continue}*$/u.test(part))) {
        throw Error("invalid emitted symbol");
    }
    if (entry.inputs.length !== binding.types.length) {
        throw Error("different argument count");
    }
    if (entry.fails !== binding.fails) {
        throw Error("incompatible failure effect");
    }
    if (entry.result.mode !== "owned") {
        throw Error("borrowing result");
    }
}

export function names(authored) {
    const reserved = new Set(authored);
    const generated = new Map();
    return key => {
        if (generated.has(key)) {
            return generated.get(key);
        }
        let local = key;
        for (let i = 1; reserved.has(local); i++) {
            local = key + "_" + i;
        }
        generated.set(key, local);
        reserved.add(local);
        return local;
    };
}

function describe(key, entry, binding, read, symbols) {
    requireBinding(entry, binding);
    const parts = moduleName(entry.module).split(".");
    const name = entry.name;
    requireModule(parts.join("/"));
    const authored = entry.inputs.map(part => part.name).filter(Boolean);
    if (new Set(authored).size !== authored.length) {
        throw Error("Duplicate parameter name");
    }
    const local = names(authored);
    const inputs = entry.inputs.map((part, i) => {
        const name = part.name || local("input" + i);
        if (part.restricted) {
            throw Error(name + " restricted input");
        }
        const shape = read(part.type, name);
        return { shape, name, mode: part.mode, rust: binding.types[i] };
    });
    const result = read(entry.result.type, "result");
    const symbol = symbols.entry([...parts, name]);
    return { key, parts, name, symbol, inputs, result, fails: binding.fails, call: "crate::" + binding.symbol };
}

function selectedFailure(plan, options, read, operations) {
    if (plan == null) {
        if (options.failure || operations.some(row => row.fallible)) {
            throw Error("Missing checked failure plan");
        }
        return null;
    }
    return { plan, report: read(plan.report, "failure report"), detail: read(plan.detail, "failure detail") };
}

function checkThreads(threads, bindings) {
    if (threads === undefined) {
        return;
    }
    if (!threads || typeof threads !== "object" || Array.isArray(threads)) {
        throw Error("Expected thread rules");
    }
    for (const key of Object.keys(threads)) {
        if (!bindings.has(key)) {
            throw Error("Unknown thread rule " + key);
        }
    }
    for (const key of bindings.keys()) {
        if (!Object.hasOwn(threads, key)) {
            throw Error("Missing thread rule " + key);
        }
        if (!["program", "any"].includes(threads[key])) {
            throw Error("Invalid thread rule " + key);
        }
    }
}

export function plan(source, manifest, options, lower) {
    if (manifest.start !== false && manifest.start !== "lib.rs") {
        throw Error("Expected a Rust library");
    }
    const entries = index(
        source.operations.filter(entry => entry.instance === options.instance),
        "program entry",
    );
    const bindings = index(manifest.exports, "Rust export");
    if (bindings.size === 0) {
        throw Error("No library exports selected");
    }
    checkThreads(options.threads, bindings);
    const opaque = new Set(options.resources?.map(item => entries.get(item.retire)?.inputs[0]?.type));
    const read = checkedGraph({ ...source, opaque }, options.instance);
    const resources = resourceTypes(options, entries, bindings, manifest, read);
    const operations = [],
        issues = [];
    for (const key of [...bindings.keys()].sort(order)) {
        try {
            const item = describe(key, entries.get(key), bindings.get(key), read, options.symbols);
            item.thread = options.threads?.[key] ?? "any";
            operations.push(lower(item, manifest.types, resources));
        } catch (error) {
            issues.push(key + " " + error.message);
        }
    }
    const symbols = new Set([options.symbols.take, options.symbols.release, options.symbols.finish]);
    for (const item of operations) {
        if (symbols.has(item.symbol)) {
            throw Error("Duplicate service export " + item.symbol);
        }
        symbols.add(item.symbol);
    }
    if (!options.development && issues.length) {
        throw Error(issues.join("\n"));
    }
    const failure = selectedFailure(source.failurePlan, options, read, operations);
    for (const owner of resources.values()) {
        if (!operations.some(row => row.key === owner.retire)) {
            throw Error(owner.retire + " missing retirement");
        }
    }
    return { operations, issues, failure, resources: [...resources.values()] };
}
