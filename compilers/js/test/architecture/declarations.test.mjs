import { inlineDeclarations } from "../../../shared/test/program/build.mjs";
import ts from "typescript";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import * as api from "@tsonic/javascript";
import { accepted, collect, prepared } from "../../build/project.mjs";

async function requestForGo() {
    const text = `declare function unused(): void;
declare function run(): void;
export function go(x: int32): int32 { run(); return x + x; }`;
    const rule = { fails: false, reenters: false, thread: "any", requires: "nothing" };
    const named = [
        ["unused", rule],
        ["run", rule],
    ];
    const root = {
        instance: "app",
        module: "main.ts",
        bytes: Buffer.from(
            inlineDeclarations(
                text,
                named.map(([name, facts]) => ({ name, facts })),
            ),
        ),
    };
    const program = accepted(api, await collect(api, false, [root], {}));
    const choices = api.createChoices();
    api.selectName(choices, 0, "go");
    return { request: prepared(api, program, choices), source: root.bytes.toString() };
}

test("the declarations have the functions of the package, with the same inputs", async () => {
    const functions = text =>
        ts
            .createSourceFile("entry.ts", text, ts.ScriptTarget.Latest, true)
            .statements.filter(ts.isFunctionDeclaration)
            .filter(node => node.modifiers?.some(modifier => modifier.kind === ts.SyntaxKind.ExportKeyword))
            .map(node => [node.name.text, node.parameters.map(parameter => parameter.name.getText())]);
    const [types, code] = await Promise.all(["build/target.d.ts", "src/index.ts"].map(path => readFile(path, "utf8")));
    assert.deepEqual(functions(types), functions(code));
    assert.ok(functions(code).length > 5);
});

test("the package exposes a writable test flag that defaults to false", async () => {
    const types = await readFile("build/target.d.ts", "utf8");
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
    const types = await readFile("build/target.d.ts", "utf8");
    const fields = name =>
        [...types.match(new RegExp("interface " + name + " \\{([^}]*)\\}"))[1].matchAll(/readonly (\w+):/g)].map(
            ([, field]) => field,
        );
    const { request, source } = await requestForGo();
    const sites = api.externals(request);
    assert.deepEqual(
        sites.map(site => site.name),
        ["run"],
    );
    assert.deepEqual(Object.keys(sites[0]), fields("ExternalSite"));
    const options = api.createOptions(false);
    api.linkFunction(options, sites[0].id, "native", api.libraryExport("./events.mjs", "named", "run"));
    const { project: output, diagnostic: failure } = api.emitJavaScript(request, options);
    assert.equal(failure, null);
    assert.deepEqual(Object.keys(output), fields("JavaScriptProject"));
    assert.deepEqual(Object.keys(output.files[0]), fields("JavaScriptFile"));
    assert.deepEqual(Object.keys(output.exports[0]), fields("JavaScriptExport"));
    assert.deepEqual(Object.keys(output.bindings[0]), fields("JavaScriptBinding"));
    const { diagnostic } = api.emitJavaScript(request, api.createOptions(false));
    assert.deepEqual(
        [diagnostic.code, Object.keys(diagnostic.site)],
        ["JS_PROVIDER", ["instance", "source", "start", "end"]],
    );
    assert.equal(source.slice(diagnostic.site.start, diagnostic.site.end), "run()");
    assert.match(types, /readonly start: number;\s+readonly end: number/);
});

test("native sites preserve the class even when an opaque id suggests a different one", async () => {
    const text = `declare class Box { constructor(); static make(): Box; size(): int32; }
export function run(): int32 { const b = new Box(); return Box.make().size(); }`;
    const rules = { fails: false, reenters: false, thread: "any", requires: "nothing", inputs: [] };
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    const facts = {
        Box: { category: "owner", release: "platform" },
        "Box.constructor": rules,
        "Box.make": rules,
        "Box.size": { ...rules, receiver: { escapes: "no" } },
    };
    api.addModule(
        project,
        "app",
        "entry.ts",
        Buffer.from(
            inlineDeclarations(
                text,
                Object.entries(facts).map(([name, facts]) => ({ name, facts })),
            ),
        ),
    );
    api.addRoot(project, "app", "entry.ts");
    const { assembly: program, diagnostics, issue, limit } = api.checkSource(project);
    assert.ok(program, JSON.stringify({ diagnostics, issue, limit }));
    const choices = api.createChoices();
    api.selectName(choices, 0, "run");
    const preparation = api.prepareJavaScript(program, choices);
    assert.equal(preparation.issue, null);
    assert.deepEqual(
        api.externals(preparation.request).map(s => [s.declaringClass, s.constructs, s.method]),
        [
            ["Box", true, false],
            ["Box", false, false],
            ["Box", false, true],
        ],
    );
});

test("the package describes exactly the accepted link rows and current target diagnostics", async () => {
    const sources = await Promise.all(
        ["build/target.d.ts", "src/selection/diagnostic.ts"].map(file => readFile(file, "utf8")),
    );
    const [declarations, diagnostics] = sources;
    const names = type =>
        [...new RegExp("export type " + type + " =\\s+([^;]+);").exec(declarations)[1].matchAll(/"([^"]+)"/g)]
            .map(match => match[1])
            .sort();
    const codes = [...diagnostics.matchAll(/^export const code\w+ = "(JS_\w+)";/gm)].map(match => match[1]);
    assert.deepEqual(names("TargetCode"), codes.sort());
    const forms = ["native", "native new", "function", "new", "read", "write", "make"];
    const accesses = ["member", "named", "object"];
    const parts = {
        same: 0,
        text: 0,
        error: 0,
        bytes: 0,
        data: 0,
        unknown: 0,
        null: 1,
        undefined: 1,
        list: 1,
        task: 1,
        promise: 1,
        spread: 1,
        function: 1,
        rest: 2,
        union: 2,
    };
    assert.deepEqual(names("LinkForm"), forms.sort());
    assert.deepEqual(names("LinkAccess"), accesses.sort());
    assert.deepEqual(names("LinkConversion"), Object.keys(parts).sort());
    function linked(form, access) {
        const options = api.createOptions(false);
        api.linkFunction(options, "owner/f", form, api.libraryExport("./file.mjs", access, "default"));
        return options;
    }
    for (const form of forms) {
        linked(form, "named");
    }
    for (const access of accesses) {
        linked("function", access);
    }
    assert.throws(() => linked("function", "default"), /Unknown access/);
    for (const [name, count] of Object.entries(parts)) {
        api.linkValue(linked("function", "named"), name, count);
    }
    for (const privateName of ["view", "record", "slice", "sequence", "async sequence"]) {
        assert.throws(() => api.linkValue(linked("function", "named"), privateName, 1), /Unknown conversion/);
    }
    const options = api.createOptions(false);
    const { request } = await requestForGo();
    const { diagnostic } = api.emitJavaScript(request, options);
    assert.equal(diagnostic.code, "JS_PROVIDER");
    assert.equal(diagnostic.related, null);
    assert.match(declarations, /readonly related: Refusal\["site"\]/);
});
