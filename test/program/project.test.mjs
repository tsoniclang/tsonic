import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "./build.mjs";

let api;

before(async () => {
    api = await compileClient("test/program/project.tsonic.ts", { roots: ["src/index.ts"] });
});

function check(files, { application = false, roots = ["entry.ts"], instances = 100, diagnostics = 100 } = {}) {
    const project = api.createProject(application, true);
    api.limitSource(project, 10, 1000000, 100000, diagnostics);
    api.limitAnalysis(project, 128, 100000000, instances);
    api.limitEvaluation(project, 10000, 128, 100000);
    for (const [path, text] of Object.entries(files)) api.addModule(project, "app", path, Buffer.from(text));
    for (const path of roots) api.addRoot(project, "app", path);
    return api.checkSource(project);
}

function accepted(result) {
    assert.equal(result.issue, null);
    assert.equal(result.limit, null);
    assert.deepEqual(result.diagnostics, []);
    assert.ok(result.program);
    return result.program;
}

function application(text) { return check({ "entry.ts": text }, { application: true }); }

test("an empty application has an exit at the closing brace", () => {
    const text = "export function main(): void {}\n";
    const program = accepted(application(text));
    assert.equal(api.returnPosition(program), text.indexOf("}"));
    assert.equal(api.instanceCount(program), 1);
});

test("application diagnostics identify the entry declaration or the offending part of its signature", () => {
    for (const [text, code, at] of [
        ["function main(): void {}", "ENTRY01", "main"],
        ["export function main(): int32 { return 1; }", "ENTRY02", "int32"],
        ["export function main(n: int32): void {}", "ENTRY03", "n:"],
        ["export function main(): void {} export function main(x: int32): void {}", "ENTRY04", "main(x"],
        ["export function main<T>(): void {}", "ENTRY05", "<T>"],
    ]) {
        const result = application(text);
        assert.equal(result.program, null);
        assert.deepEqual(result.diagnostics.map(d => [d.code, d.site.start]), [[code, text.indexOf(at)]], text);
    }
});

test("only the root closure publishes code or constants and spends the instance budget", () => {
    const text = "function dead(): int32 {return 30 + 12;} export function run(): int32 {return 1;}";
    const program = accepted(check({ "entry.ts": text }, { instances: 1 }));
    assert.equal(api.instanceCount(program), 1);
    assert.equal(api.constantCount(program), 1);
    assert.deepEqual(api.programEntries(program), [{ root: 0, name: "run" }]);
    const invalid = check({ "entry.ts": text.replace("30 + 12", "false") });
    assert.equal(invalid.program, null);
    assert.deepEqual(invalid.diagnostics.map(d => d.code), ["BODY02"]);
});

test("mutual recursion reserves each function once and stops at the instance limit", () => {
    const files = { "entry.ts": "function odd(n:int32):boolean{return n !== 0 && even(n-1);}" +
        "export function even(n:int32):boolean{return n === 0 || odd(n-1);}" };
    assert.equal(api.instanceCount(accepted(check(files, { instances: 2 }))), 2);
    const limited = check(files, { instances: 1 });
    assert.equal(limited.program, null);
    assert.equal(limited.limit.dimension, "instances");
});

test("two uninitialized reads have distinct primary sites and the same declaration", () => {
    const text = "export function run(): int32 {let y: int32; return y + y;}";
    const result = check({ "entry.ts": text });
    assert.equal(result.program, null);
    assert.deepEqual(result.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]), [
        ["LOCAL01", text.indexOf("y +"), text.indexOf("y:")],
        ["LOCAL01", text.lastIndexOf("y"), text.indexOf("y:")],
    ]);
    const capped = check({ "entry.ts": text }, { diagnostics: 1 });
    assert.deepEqual(capped.diagnostics, []);
    assert.equal(capped.limit.dimension, "diagnostics");
});

test("two roots re-exporting a function keep their own names and share the body", () => {
    const files = {
        "z.ts": 'export { f as second } from "./lib.js";',
        "lib.ts": "export function f(): int32 {return 7;}",
        "a.ts": 'export { f as first } from "./lib.js";',
    };
    const program = accepted(check(files, { roots: ["z.ts", "a.ts"] }));
    assert.equal(api.instanceCount(program), 1);
    assert.deepEqual(api.programModules(program).map(m => m.module), ["a.ts", "lib.ts", "z.ts"]);
    assert.deepEqual(api.programEntries(program), [{ root: 2, name: "second" }, { root: 0, name: "first" }]);
});
