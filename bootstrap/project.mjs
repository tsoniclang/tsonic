import { readFile } from "node:fs/promises";
import { sources } from "./sources.mjs";
import { declarations } from "./declarations.mjs";

// All semantic inputs are ordinary library roots. The adapter only supplies
// paths, bytes, bindings and the caller's limits, in stable root order.
export function inventory() {
    const modules = declarations();
    const paths = [...sources, ...modules.map(m => m.source)];
    return { packageInstance: "@tsonic/host", prelude: false, sources: paths, roots: paths, modules };
}

export async function frontend(read = path => readFile(new URL("../src/" + path, import.meta.url))) {
    const spec = inventory();
    const contracts = new Map(spec.modules.map(m => [m.source, m]));
    const files = [];
    for (const path of spec.sources) {
        const external = contracts.get(path);
        files.push({ path, bytes: external ? Buffer.from(external.text) : await read(path), external });
    }
    return { spec, files };
}

export function contract(api, key, external) {
    if (!external) return null;
    const parameter = p => api.parameter(p.normalWrite, p.failureWrite, p.retained, p.callback, p.condition, p.obligation);
    const operation = op => api.operation(op.start, op.parameters.map(parameter), op.failure,
        op.affinity, op.reentrant, op.obligation);
    return api.contract(key, external.revision, external.text, external.operations.map(operation));
}

const core = 'export type { borrow, owned, uint32, uint64 } from "tsonic/core";\nexport { move } from "tsonic/core";\n';

export async function check(api, {spec, files}, options = {}) {
    const host = spec.packageInstance;
    const instance = options.instance ?? "@tsonic/host-input";
    const inputs = [], roots = [], bridges = [], mappings = [];
    function add(owner, path, bytes, external) {
        const key = api.moduleKey(owner, path);
        roots.push(key);
        inputs.push(api.source(key, path, bytes, contract(api, key, external)));
    }
    for (const {path,bytes,external} of files) add(host, path, bytes, external);
    let target = null;
    if (!options.standalone) {
        function map(name, path) {
            mappings.push(api.mapModule(instance, name, api.moduleKey(host, path)));
        }
        function unit(path, bytes, external) {
            if (path === "compiler/input.ts" || options.bridges?.includes(path)) bridges.push(roots.length);
            if (path === options.target) target = roots.length;
            add(instance, path, bytes, external);
        }
        map(host, "index.ts");
        unit("compiler/input.ts", await readFile(new URL("input.ts", import.meta.url)));
        unit("compiler/core.ts", Buffer.from(core));
        if (options.extend) await options.extend(unit, map);
        if (options.target && target === null) throw Error("Missing target root " + options.target);
    }
    const limits = api.projectLimits(4096, 67108864, 4000000, 10000, 512, 500000000, 100000, 10000000, 256, 33554432);
    const result = api.checkSource(api.library(roots, inputs, mappings, limits, false));
    return { result, bridges, target, hostRoot: spec.roots.indexOf("index.ts") };
}

export function describe(api, result) {
    const kind = api.outcomeKind(result);
    if (kind === "Invalid") return kind + " " + api.inputIssue(result);
    if (kind === "Limited") return kind + " " + api.limitDimension(result);
    if (kind !== "Accepted") {
        return Array.from({length: api.diagnosticCount(result)}, (_, i) => [
            api.diagnosticPath(result,i), api.diagnosticLine(result,i)+1, api.diagnosticColumn(result,i)+1,
            api.diagnosticCode(result,i)
        ].join(" ")).join("\n");
    }
    return [kind, api.moduleCount(result), "modules", api.declarationCount(result), "declarations",
        api.entryCount(result), "entries"].join(" ");
}
