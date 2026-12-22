// The interface of the released compiler 0.2.0.
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { called } from "./values.mjs";

const dimensions = ["modules", "bytes", "nodes", "diagnostics", "depth", "work", "instances", "evaluationSteps", "evaluationFrames", "evaluationBytes"];

export async function released(directory) {
    const api = await import(pathToFileURL(join(resolve(directory), "dist/index.js")));
    return {
        check(project) { return outcomeOf(api, api.checkSource(build(api, project)), project); },
        async call(project, calls) {
            const emission = emit(api, project, [...new Set(calls.map(row => row.call))]);
            if (emission.project === null) return { failed: emission.diagnostic.code + " " + emission.diagnostic.message };
            const functions = await load(emission.project);
            return { calls: calls.map(row => called(functions.get(row.call), row.with ?? [])) };
        },
    };
}

function contractOf(api, { instance, module, revision, text, operations }) {
    const parameter = ({ normal = "None", failure = "None", retained = false, callback = "Never", condition = "None", obligation = null }) =>
        api.parameter(normal, failure, retained, callback, condition, obligation);
    return api.contract(api.moduleKey(instance, module), revision, text, operations.map(row => api.operation(row.start,
        row.parameters.map(parameter), row.mayFail ? "MayFail" : "Never", row.independent ? "Independent" : "CallingThread",
        row.reentrant ?? false, row.obligation ?? null)));
}

// A diagnostic names its module only by its path, and two modules can have the same one.
const marked = (path, position) => path === "" ? "" : position + ":" + path;
const unmarked = path => path === null ? null : path.replace(/^\d+:/, "");

function build(api, { modules, roots, library, maps, prelude, limits }) {
    const keys = new Map(modules.map(row => [row.instance + "\0" + row.module, api.moduleKey(row.instance, row.module)]));
    const key = ([instance, module]) => keys.get(instance + "\0" + module) ?? api.moduleKey(instance, module);
    const inputs = modules.map((row, i) => api.projectSource(key([row.instance, row.module]), row.logical, marked(row.path, i), row.bytes,
        row.contract === null ? null : contractOf(api, row.contract)));
    const mappings = maps.map(([owner, specifier, target]) => api.mapModule(owner, specifier, key(target)));
    const ceilings = api.projectLimits(...dimensions.map(name => limits[name]));
    return library ? api.library(roots.map(key), inputs, mappings, ceilings, prelude)
        : api.application(key(roots[0]), inputs, mappings, ceilings, prelude);
}

function diagnosticOf(api, result, index, moduleOf) {
    const related = Array.from({ length: api.relatedCount(result, index) }, (_, n) => ({
        module: moduleOf(api.relatedPath(result, index, n)), start: api.relatedStart(result, index, n), end: api.relatedEnd(result, index, n),
    }));
    return {
        code: api.diagnosticCode(result, index), module: moduleOf(api.diagnosticPath(result, index)),
        start: api.diagnosticStart(result, index), end: api.diagnosticEnd(result, index), related,
        expected: api.diagnosticExpected(result, index), actual: api.diagnosticActual(result, index),
        spelling: api.diagnosticSpelling(result, index), production: api.diagnosticProduction(result, index),
    };
}

function exportsOf(api, result, project) {
    if (!project.library) return ["main"];
    const program = api.checkedProgram(result), names = [];
    for (let root = 0; root < project.roots.length; root += 1) {
        for (let i = 0; i < api.entryCount(result); i += 1) {
            if (api.publicEntry(program, i, root) !== null) names.push(api.entryName(result, i));
        }
    }
    return names;
}

function outcomeOf(api, result, project) {
    const paths = new Map(project.modules.map((row, i) => [marked(row.path, i), [row.instance, row.module]]));
    switch (api.outcomeKind(result)) {
        case "Accepted":
            return { accepted: exportsOf(api, result, project) };
        case "Rejected":
            return { refused: Array.from({ length: api.diagnosticCount(result) }, (_, i) => diagnosticOf(api, result, i, path => paths.get(path) ?? null)) };
        case "Limited":
            return { limited: { dimension: api.limitDimension(result), used: api.limitUsed(result), requested: Number(api.limitRequested(result)) } };
        default:
            return { invalid: { code: api.inputIssue(result), field: api.inputField(result), instance: api.inputPackage(result),
                module: api.inputModule(result), path: unmarked(api.inputPath(result)) } };
    }
}

function emit(api, project, names) {
    const program = api.checkedProgram(api.checkSource(build(api, project)));
    return api.emitJavaScript(program, api.projectOptions([], names.map(name => api.compilerSelection(program, 0, name)), false, []));
}

// The exported functions of the emitted modules, by name. The files stay in a folder below .temp.
async function load({ files, exports }) {
    await mkdir(".temp", { recursive: true });
    const folder = await mkdtemp(resolve(".temp/case-"));
    for (const file of files) await writeFile(join(folder, file.path), file.text);
    const functions = new Map();
    for (const { name, module } of exports) functions.set(name, (await import(pathToFileURL(join(folder, module))))[name]);
    return functions;
}
