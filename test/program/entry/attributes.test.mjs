import assert from "node:assert/strict";
import { before, test } from "node:test";
import { compileClient } from "../build.mjs";

let api;
before(async () => { api = await compileClient("test/program/entry/attributes.tsonic.ts", { roots: ["src/index.ts"] }); });

function compile(text) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 1000);
    api.limitEvaluation(project, 10000, 64, 500000);
    api.addModule(project, "app", "entry.ts", Buffer.from(text));
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    assert.deepEqual([...result.diagnostics].map(row => [row.code, row.site.start]), []);
    assert.ok(result.program, result.limit?.dimension ?? result.issue);
    return result.program;
}

test("attributes keep marker and argument sites in source order and use written parameter positions", () => {
    const text = `
const note: string = "replace";
attr(deprecated(note), { y: deprecated("second"), x: deprecated("first") });
export function run(x: int32, y: int32, z: int32): int32 { return x + y + z; }`;
    const program = compile(text);
    assert.deepEqual(api.subjects(program), ["run", "run.y", "run.x"]);
    assert.deepEqual([null, 0, 1, 2].map(i => api.deprecation(program, 0, i)), ["replace", "first", "second", null]);
    for (const [i, argument] of ["note", '"second"', '"first"'].entries()) {
        const start = text.indexOf(`deprecated(${argument})`);
        assert.equal(api.markerStart(program, i), start);
        assert.equal(api.argumentStart(program, i), start + "deprecated(".length);
    }
});
