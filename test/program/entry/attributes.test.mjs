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

test("private aliases of the same record keep distinct selected declarations and fields", () => {
    const program = compile(`
attr(deprecated("old"), { total: deprecated("old field") });
type Old = { total: int32 };
type New = { total: int32 };
export function marked(x: Old): int32 { return x.total; }
export function plain(x: New): int32 { return x.total; }
export function together(x: New, y: Old, z: Old): int32 { return x.total + y.total + z.total; }`);
    assert.deepEqual(api.subjects(program), ["Old", "Old.total"]);
    assert.deepEqual(api.selectedSubjects(program, "marked"), ["Old", "Old.total"]);
    assert.deepEqual(api.selectedSubjects(program, "plain"), []);
    assert.deepEqual(api.selectedSubjects(program, "together"), ["Old", "Old.total"]);
});

test("closed records retain their requests once in source order across a reversed signature", () => {
    const program = compile(`
attr(deprecated("first"));
type First = { value: int32 };
attr(deprecated("unused"));
type Unused = { value: int32 };
attr(deprecated("second"));
type Second = { value: int32 };
attr(deprecated("function"), { x: deprecated("parameter") });
export function combine(x: Second, y: First): int32 { return x.value + y.value; }`);
    assert.equal(api.sameRecordInputs(program), true);
    assert.deepEqual(api.subjects(program), ["First", "Unused", "Second", "combine", "combine.x"]);
    assert.deepEqual(api.selectedSubjects(program, "combine"), ["First", "Second", "combine", "combine.x"]);
});

test("selected subjects follow alias and field types without selecting a dead use", () => {
    const program = compile(`
attr(deprecated("old"), { total: deprecated("field") });
type Old = { total: int32 };
type Alias = Old;
type Wrap = { v: Alias };
export function read(x: Wrap): int32 { return x.v.total; }
export function skip(): int32 {
    if (false) { const x: Old = { total: 1 }; return x.total; }
    return 2;
}`);
    assert.deepEqual(api.selectedSubjects(program, "read"), ["Old", "Old.total"]);
    assert.deepEqual(api.selectedSubjects(program, "skip"), []);
});

test("a selected class includes its field and used method", () => {
    const program = compile(`
attr(deprecated("class"), { total: deprecated("field"), read: deprecated("method"), unused: deprecated("unused") });
class Holder {
    total: int32;
    constructor(x: int32) { this.total = x; }
    read(): int32 { return this.total; }
    unused(): int32 { return 3; }
}
export function run(x: Holder): int32 { return x.read(); }`);
    assert.deepEqual(api.selectedSubjects(program, "run"), ["Holder", "Holder.total", "Holder.read"]);
});
