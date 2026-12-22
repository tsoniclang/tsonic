import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/host";

function check(text, bytes = 100000) {
    const project = api.createProject(false, true);
    api.limitSource(project, 1, bytes, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 100);
    api.limitEvaluation(project, 1000, 64, 10000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    return api.checkSource(project);
}

test("null is a missing project and omitting the argument is a caller error", () => {
    const result = api.checkSource(null);
    assert.deepEqual(result.issue, { code: "IN01", field: "project", instance: null, module: null, path: null });
    assert.deepEqual([result.program, result.limit, result.diagnostics], [null, null, []]);
    assert.throws(() => api.checkSource(), TypeError);
    assert.throws(() => api.checkSource(undefined), TypeError);
    assert.throws(() => api.checkSource({}), TypeError);
});

test("the installed package returns a program and describes its modules and exports", () => {
    const result = check("export function run(): int32 { return 42; }");
    assert.deepEqual([result.issue, result.limit, result.diagnostics], [null, null, []]);
    assert.ok(result.program);
    assert.deepEqual(api.programModules(result.program), [{ instance: "app", module: "entry.ts", path: "entry.ts" }]);
    assert.deepEqual(api.programEntries(result.program), [{ root: 0, name: "run" }]);
});

test("a source diagnostic and a resource refusal are different results", () => {
    const text = "export function run(): int32 { return false; }";
    const rejected = check(text);
    assert.deepEqual([rejected.issue, rejected.limit, rejected.program], [null, null, null]);
    assert.deepEqual(rejected.diagnostics.map(d => [d.code, d.site.start, d.related[0].start]),
        [["BODY02", text.indexOf("false"), text.indexOf("int32")]]);
    const refused = check(text, text.length - 1);
    assert.deepEqual([refused.program, refused.issue, refused.diagnostics], [null, null, []]);
    assert.equal(refused.limit.dimension, "bytes");
});
