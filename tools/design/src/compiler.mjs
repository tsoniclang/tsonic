// Both a working tree and a history comparison use the caller's built package.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { fingerprint } from "../../../compilers/shared/bootstrap/integrity.mjs";

const host = process.env.TSONIC_DESIGN_HOST ?? resolve(import.meta.dirname, "../../../compilers/shared");
const command = "npm --prefix compilers/shared run build";
const entries = JSON.parse(readFileSync(resolve(host, "package.json"), "utf8")).exports;

// An older build reads the files by the rules of its own sources.
async function current() {
    const { sources } = JSON.parse(readFileSync(resolve(host, "dist/build.json"), "utf8"));
    if (sources !== (await fingerprint([resolve(host, "src"), resolve(host, "bootstrap")]))) {
        throw Error(
            "The build in " + host + " is older than its sources. Build the shared compiler first with " + command,
        );
    }
}

async function load(name) {
    const entry = entries[name];
    const path = resolve(host, typeof entry === "string" ? entry : entry.import);
    if (!existsSync(path)) {
        throw Error("Missing " + path + ". Build the shared compiler first with " + command);
    }
    await current();
    return import(pathToFileURL(path));
}

export const api = await load(".");

// The compiler owns both the token boundaries and the interpretation of escapes.
// Keep only the facts used by comparison, so the inspection can retire with this read.
const observed = new WeakMap();

function read(result, file) {
    if (result.kind !== "Value") {
        throw Error(file + ":1 <file> incomplete compiler query " + result.kind);
    }
    return result.value;
}

function inventory(view, file, fileName, text) {
    const paths = [],
        members = new Map(),
        blocks = new Map();
    const info = node => read(api.nodeInfo(view, node), fileName);
    const edges = node => read(api.children(view, node), fileName);
    const root = read(api.rootNode(view, file), fileName);
    if (root === null || info(root).kind !== "Module") {
        throw Error(fileName + ":1 <file> rule 1 missing compiler module");
    }

    function path(node) {
        for (const child of edges(node)) {
            if (child.role === "path") {
                const row = info(child.node);
                const { start, end, line } = row.site;
                if (row.kind !== "ModulePath" || row.value === null) {
                    throw Error(fileName + ":" + (line + 1) + " <file> rule 1 expected the decoded module path");
                }
                paths.push({ request: row.value, spelling: text.slice(start, end), line: line + 1 });
            }
        }
    }
    function span(row) {
        const { start, end } = row.site;
        return { start, end };
    }
    // Follow the children of a statement as well. A block may belong to
    // a handler, a nested branch or a function inside an expression.
    function visit(node, row) {
        if (row.kind === "Block") {
            const steps = [];
            blocks.set(row.site.start, steps);
            for (const child of edges(node)) {
                if (child.role === "statements") {
                    const step = info(child.node);
                    steps.push(span(step));
                    visit(child.node, step);
                }
            }
        } else {
            for (const child of edges(node)) {
                visit(child.node, info(child.node));
            }
        }
    }
    function declarations(parent, role) {
        const result = [];
        for (const child of edges(parent)) {
            if (child.role !== role) {
                continue;
            }
            const node = child.node;
            const row = info(node);
            result.push(span(row));
            if (row.kind === "ModuleList") {
                path(node);
            } else if (row.kind === "Contract") {
                members.set(row.site.start, declarations(node, "members"));
            } else if (row.kind === "Routine" || row.kind === "Constructor") {
                for (const part of edges(node)) {
                    if (part.role === "body") {
                        visit(part.node, info(part.node));
                    }
                }
            }
        }
        return result;
    }
    const items = declarations(root, "items");
    return { items, members, blocks, paths };
}

export function syntax(unit) {
    if (observed.has(unit)) {
        return observed.get(unit);
    }
    const { fileName, text } = unit;
    const view = api.parseFile(fileName, Buffer.from(text));
    const outcome = api.outcome(view);
    if (outcome.kind !== "Parsed") {
        const failure = api.findings(view)[0];
        const line = (failure?.site.line ?? 0) + 1;
        const reason = failure ? failure.code + " " + failure.message : outcome.kind;
        throw Error(fileName + ":" + line + " <file> rule 1 " + reason);
    }
    const file = read(api.files(view).at(0), fileName);
    if (!read(api.fileInfo(view, file), fileName).complete) {
        throw Error(fileName + ":1 <file> rule 1 incomplete compiler parse");
    }
    const comments = [];
    if (text.includes("//") || text.includes("/*")) {
        const tokens = read(api.tokens(view, file), fileName);
        if (tokens[tokens.length - 1]?.site.start !== text.length) {
            throw Error(fileName + ":1 <file> incomplete compiler token stream");
        }
        for (const token of tokens) {
            if (token.kind.endsWith("Comment")) {
                const { start, end } = token.site;
                comments.push({ pos: start, end, raw: text.slice(start, end) });
            }
        }
    }
    const result = { comments, ...inventory(view, file, fileName, text) };
    observed.set(unit, result);
    return result;
}

let sources;
export function platform() {
    sources ??= load("./build").then(async ({ portable, formats }) => ({
        platform: (await portable()).spec.modules,
        format: formats(),
    }));
    return sources;
}

// No driver, test declarations or writer inputs participate in a skeleton check.
export function inspect({ modules, maps, ambients }) {
    const project = api.createInspectionProject(false);
    api.limitSource(project, 4096, 64 * 1024 * 1024, 4_000_000, 10_000);
    api.limitAnalysis(project, 512, 500_000_000, 100_000);
    api.limitEvaluation(project, 10_000_000, 256, 32 * 1024 * 1024);
    for (const { instance, module, logical, bytes } of modules) {
        api.addModule(project, instance, module, bytes);
        api.nameModule(project, logical, logical, module);
    }
    for (const { instance, module } of modules) {
        api.addRoot(project, instance, module);
    }
    for (const [owner, request, [instance, module]] of maps) {
        api.mapModule(project, owner, request, instance, module);
    }
    const started = new Set();
    for (const { instance, specifier, path, start, end } of ambients) {
        if (!started.has(instance)) {
            api.beginAutoImports(project, instance, path, start, end);
            started.add(instance);
        }
        api.useAmbient(project, instance, specifier, path, start, end);
    }
    return api.inspectProject(project);
}
