import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as api from "../dist/index.js";
import { generateDetached, generateHost } from "../scripts/generate.mjs";

const outside = new URL("../examples/outside/", import.meta.url);
const settings = JSON.parse(readFileSync(new URL("tsonic.json", outside)));
const pkg = JSON.parse(readFileSync(new URL("package.json", outside)));
const selection = Object.entries(settings.targets.rust.exports);
const source = { instance: "common", module: "failure.ts", factory: "makeReport" };
export const options = {
    identity: pkg.name, version: pkg.version, instance: "project", prefix: "service",
    provider: "sample:", consumerPackage: "@example/client", consumers: ["csharp", "mojo"], systems: ["linux", "macos"],
    resources: [{ retire: "credits.retire", closed: { kind: "Other", code: "CLOSED", message: "Closed credit" } }]
};

function example() {
    const project = api.createProject(false);
    api.limitSource(project, 50, 1000000, 200000, 100);
    api.limitAnalysis(project, 1000, 3000000, 1000);
    api.limitEvaluation(project, 100000, 100, 500000);
    for (const [file] of selection) {
        const path = file.slice(4);
        api.addModule(project, options.instance, path, readFileSync(new URL(file, outside)));
        api.addRoot(project, options.instance, path);
    }
    api.addModule(project, source.instance, source.module, readFileSync(new URL("../../../common/src/failure.ts", outside)));
    api.addProvider(project, source.instance, source.module);
    const checked = api.checkSource(project);
    assert(checked.program, JSON.stringify(checked.diagnostics[0] ?? checked.issue));
    return checked.program;
}

function detached(program, operations) {
    const failurePlan = api.checkedFailure(program, source.instance, source.module, source.factory);
    assert(failurePlan);
    const aliases = api.checkedAliases(program);
    const ids = new Set(aliases.map(row => row.type));
    ids.add(failurePlan.report);
    for (const row of operations) {
        for (const arg of row.inputs) ids.add(arg.type);
        ids.add(row.result.type);
    }
    const shapes = [];
    for (const id of ids) {
        const shape = api.checkedShape(program, id);
        shapes.push(shape);
        for (const part of shape.parts) ids.add(part.type);
    }
    return JSON.parse(JSON.stringify({ operations, shapes, failurePlan, aliases }));
}

function emit(program, operations) {
    const opts = api.createOptions();
    api.selectReport(opts, source.instance, source.module, source.factory);
    for (const [i, row] of operations.entries()) {
        const names = settings.targets.rust.exports["src/" + row.module];
        if (row.instance === options.instance && names?.includes(row.name)) api.selectEntry(opts, i);
    }
    const result = api.emitRust(program, opts);
    assert(result.project, JSON.stringify(result.diagnostic));
    return result.project;
}

const program = example();
const operations = api.checkedOperations(program);
export const project = emit(program, operations);
const { manifest } = project;
export const graph = detached(program, operations);
export const command = { ...manifest, target: "rust", start: "lib.rs", types: manifest.types.map(({ category, ...type }) => ({
    ...type, kind: category
})) };
const expected = generateHost(program, manifest, { ...options, failure: source });
const actual = generateDetached(graph, command, options);
assert.equal(actual.operations.length, selection.flatMap(([, names]) => names).length);
assert.deepEqual(actual.files, expected.files);
assert.deepEqual(actual.facts, expected.facts);
assert.throws(() => generateDetached({ ...graph, failurePlan: null }, command, options), /failure plan/);
const wrong = structuredClone(graph);
wrong.failurePlan.kinds.reverse();
assert.throws(() => generateDetached(wrong, command, options), /failure alternative/);
const broken = structuredClone(graph);
broken.shapes = broken.shapes.filter(row => row.id !== graph.failurePlan.detail);
assert.throws(() => generateDetached(broken, command, options), /missing checked shape/);
assert.equal(api.checkedFailure(program, source.instance, source.module, "different"), null);
