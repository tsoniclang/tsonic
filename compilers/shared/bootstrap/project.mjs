import { catalog } from "./catalog.mjs";
import { readFile } from "node:fs/promises";
import { sources } from "./sources.mjs";
import { declarations } from "./declarations.mjs";
import { inlineDeclarations } from "./statements.mjs";

// All semantic inputs are ordinary library roots. The adapter only supplies
// paths, bytes, bindings and the caller's limits, in stable root order.
function inventory(modules) {
    const paths = [...sources, ...modules.map(m => m.source)];
    return { packageInstance: "@tsonic/host", sources: paths, roots: paths, modules };
}

// `seed` is false for the compiler of this repository, which knows the names of the language.
export async function frontend(
    read = path => readFile(new URL("../src/" + path, import.meta.url)),
    platform,
    seed = true,
) {
    const spec = inventory(declarations(platform ?? (await catalog()), seed));
    const contracts = new Map(spec.modules.map(m => [m.source, m]));
    const files = [];
    for (const path of spec.sources) {
        const external = contracts.get(path);
        files.push({ path, bytes: external ? Buffer.from(external.text) : await read(path), external });
    }
    return { spec, files };
}

// The portable compiler reads native declarations from the same bytes as any library.
export async function portable() {
    const { files, spec } = await frontend(undefined, undefined, false);
    const modules = spec.modules.map(inlineDeclarations);
    const declarations = new Map(modules.map(row => [row.source, Buffer.from(row.text)]));
    const sources = files.map(({ path, bytes }) => ({ path, bytes: declarations.get(path) ?? bytes }));
    return { files: sources, spec: { ...spec, modules } };
}

export function contract(api, key, external) {
    if (!external) {
        return null;
    }
    const parameter = p =>
        api.parameter(p.normalWrite, p.failureWrite, p.retained, p.callback, p.condition, p.obligation);
    const operation = op =>
        api.operation(op.start, op.parameters.map(parameter), op.failure, op.affinity, op.reentrant, op.obligation);
    return api.contract(key, external.revision, external.text, external.operations.map(operation));
}

export async function check(api, { spec, files }, options = {}) {
    const host = spec.packageInstance;
    const instance = options.instance ?? "@tsonic/host-input";
    const inputs = [],
        roots = [],
        mappings = [];
    function add(owner, path, bytes, external) {
        const key = api.moduleKey(owner, path);
        roots.push(key);
        inputs.push(api.source(key, path, bytes, contract(api, key, external)));
    }
    for (const { path, bytes, external } of files) {
        add(host, path, bytes, external);
    }
    let target = null;
    function map(name, path) {
        mappings.push(api.mapModule(instance, name, api.moduleKey(host, path)));
    }
    function unit(path, bytes, external) {
        if (path === options.target) {
            target = roots.length;
        }
        add(instance, path, bytes, external);
    }
    if (options.extend) {
        await options.extend(unit, map);
    }
    if (options.target && target === null) {
        throw Error("Missing target root " + options.target);
    }
    const limits = api.projectLimits(4096, 67108864, 4000000, 10000, 512, 500000000, 100000, 10000000, 256, 33554432);
    const result = api.checkSource(api.library(roots, inputs, mappings, limits, false));
    const hostRoot = spec.roots.indexOf("index.ts");
    return { result, entryRoots: target === null ? [hostRoot] : [hostRoot, target], target, hostRoot };
}

export function describe(api, result) {
    const kind = api.outcomeKind(result);
    if (kind === "Invalid") {
        return kind + " " + api.inputIssue(result);
    }
    if (kind === "Limited") {
        return kind + " " + api.limitDimension(result);
    }
    if (kind !== "Accepted") {
        return Array.from({ length: api.diagnosticCount(result) }, (_, i) =>
            [
                api.diagnosticPath(result, i),
                api.diagnosticLine(result, i) + 1,
                api.diagnosticColumn(result, i) + 1,
                api.diagnosticCode(result, i),
            ].join(" "),
        ).join("\n");
    }
    return [
        kind,
        api.moduleCount(result),
        "modules",
        api.declarationCount(result),
        "declarations",
        api.entryCount(result),
        "entries",
    ].join(" ");
}
