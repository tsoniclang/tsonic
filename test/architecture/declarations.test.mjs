import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import * as api from "@tsonic/javascript";
import { accepted, collect, prepared } from "../../scripts/project.mjs";

async function requestForGo() {
    const text = `declare function unused(): void;
declare function run(): void;
export function go(x: int32): int32 { run(); return x + x; }`;
    const rule = { fails: false, reenters: false, thread: "any", requires: "nothing" };
    const named = { text, rules: { unused: rule, run: rule } };
    const root = { instance: "app", module: "main.ts", bytes: Buffer.from(text), named };
    const program = accepted(api, await collect(api, false, [root], {}));
    const choices = api.createChoices();
    api.selectName(choices, 0, "go");
    return prepared(api, program, choices);
}

test("the declarations have the functions of the package, with the same inputs", async () => {
    const functions = text => [...text.matchAll(/^export function (\w+)\(([^)]*)\)/gm)]
        .map(([, name, inputs]) => [name, inputs.split(",").map(input => input.trim().split(":")[0])]);
    const [types, code] = await Promise.all(["compiler/target.d.ts", "src/index.ts"].map(path => readFile(path, "utf8")));
    assert.deepEqual(functions(types), functions(code));
    assert.ok(functions(code).length > 5);
});

test("the package exposes a writable test flag that defaults to false", async () => {
    const types = await readFile("compiler/target.d.ts", "utf8");
    assert.match(types, /export type JavaScriptOptions = Handle<"JavaScriptOptions"> & \{ test: boolean \};/);
    for (const worker of [false, true]) {
        const options = api.createOptions(worker);
        assert.equal(options.test, false);
        options.test = true;
        assert.equal(options.test, true);
        assert.equal(api.createOptions(worker).test, false);
    }
});

test("the results have the fields that the declarations name", async () => {
    const types = await readFile("compiler/target.d.ts", "utf8");
    const fields = name => [...types.match(new RegExp("interface " + name + " \\{([^}]*)\\}"))[1].matchAll(/readonly (\w+):/g)].map(([, field]) => field);
    const request = await requestForGo();
    const sites = api.externals(request);
    assert.deepEqual(sites.map(site => site.name), ["run"]);
    assert.deepEqual(Object.keys(sites[0]), fields("ExternalSite"));
    const options = api.createOptions(false);
    api.linkFunction(options, sites[0].id, "native", "./events.mjs", "named", "run");
    const { project: output, diagnostic: failure } = api.emitJavaScript(request, options);
    assert.equal(failure, null);
    assert.deepEqual(Object.keys(output), fields("JavaScriptProject"));
    assert.deepEqual(Object.keys(output.files[0]), fields("JavaScriptFile"));
    assert.deepEqual(Object.keys(output.exports[0]), fields("JavaScriptExport"));
    assert.deepEqual(Object.keys(output.bindings[0]), fields("JavaScriptBinding"));
    const { diagnostic } = api.emitJavaScript(request, api.createOptions(false));
    assert.deepEqual([diagnostic.code, Object.keys(diagnostic.site)], ["JS_PROVIDER", ["instance", "source", "start"]]);
});

test("native sites preserve the class even when an opaque id suggests a different one", async () => {
    const { nameAll } = await import(new URL("statements.mjs", import.meta.resolve("@tsonic/host/build")));
    const text = `declare class Box { constructor(); static make(): Box; size(): int32; }
export function run(): int32 { const b = new Box(); return Box.make().size(); }`;
    const rules = { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [] };
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    const facts = { Box: { category: "owner", release: "platform" }, "Box.constructor": rules, "Box.make": rules,
        "Box.size": { ...rules, receiver: { escapes: "no" } } };
    nameAll(api, project, { instance: "app", module: "entry.ts" }, text,
        Object.entries(facts).map(([name, facts], i) => ({ name, facts, id: "opaque#Other." + i })));
    api.addRoot(project, "app", "entry.ts");
    const { program, diagnostics, issue, limit } = api.checkSource(project);
    assert.ok(program, JSON.stringify({ diagnostics, issue, limit }));
    const choices = api.createChoices();
    api.selectName(choices, 0, "run");
    const preparation = api.prepareJavaScript(program, choices);
    assert.equal(preparation.issue, null);
    assert.deepEqual(api.externals(preparation.request).map(s => [s.declaringClass, s.constructs, s.method]), [
        ["Box", true, false], ["Box", false, false], ["Box", false, true],
    ]);
});
