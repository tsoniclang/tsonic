// Both a working tree and a history comparison use the caller's built package.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const host = process.env.TSONIC_DESIGN_HOST ?? resolve(import.meta.dirname, "../../../compilers/shared");
const entries = JSON.parse(readFileSync(resolve(host, "package.json"), "utf8")).exports;
function load(name) {
    const entry = entries[name];
    const path = resolve(host, typeof entry === "string" ? entry : entry.import);
    if (!existsSync(path)) {
        throw Error(
            "Missing " + path + ". Build the shared compiler first with npm --prefix compilers/shared run build",
        );
    }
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

export function syntax(unit) {
    if (observed.has(unit)) {
        return observed.get(unit);
    }
    const { fileName, text } = unit;
    const view = api.parseFile(fileName, Buffer.from(text));
    const file = read(api.files(view).at(0), fileName);
    const comments = [],
        paths = [];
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
    const root = read(api.rootNode(view, file), fileName);
    if (root !== null) {
        for (const item of read(api.children(view, root), fileName)) {
            if (read(api.nodeInfo(view, item.node), fileName).kind !== "ModuleList") {
                continue;
            }
            for (const child of read(api.children(view, item.node), fileName)) {
                if (child.role !== "path") {
                    continue;
                }
                const row = read(api.nodeInfo(view, child.node), fileName);
                if (row.kind !== "ModulePath" || row.value === null) {
                    throw Error(fileName + ":1 <file> expected the decoded module path");
                }
                const { start, end, line } = row.site;
                paths.push({ request: row.value, spelling: text.slice(start, end), line: line + 1 });
            }
        }
    }
    const result = { comments, paths };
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
