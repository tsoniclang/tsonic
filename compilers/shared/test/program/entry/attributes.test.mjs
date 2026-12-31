import assert from "node:assert/strict";
import { before, test } from "node:test";
import { build } from "../../cases/current.mjs";
import { projectOf } from "../../cases/read.mjs";
import { compileClient } from "../build.mjs";

let api;
before(async () => {
    api = await compileClient("test/program/entry/attributes.tsonic.ts", { roots: ["src/index.ts"] });
});

function compile(text) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 100000, 10000, 100);
    api.limitAnalysis(project, 128, 1000000, 1000);
    api.limitEvaluation(project, 10000, 64, 500000);
    api.addModule(
        project,
        "app",
        "entry.ts",
        Buffer.from(text + '\nimport { attr, deprecated } from "lang:attributes";'),
    );
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    assert.deepEqual(
        [...result.diagnostics].map(row => [row.code, row.site.start]),
        [],
    );
    assert.ok(result.assembly?.program, result.limit?.dimension ?? result.issue);
    return result.assembly?.program;
}

test("attributes keep marker and argument sites in source order and use written parameter positions", () => {
    const text = `
const note: string = "replace";
attr(deprecated(note), { y: deprecated("second"), x: deprecated("first") });
export function run(x: int32, y: int32, z: int32): int32 { return x + y + z; }`;
    const program = compile(text);
    assert.deepEqual(api.subjects(program), ["run", "run.y", "run.x"]);
    assert.deepEqual(
        [null, 0, 1, 2].map(i => api.deprecation(program, 0, i)),
        ["replace", "first", "second", null],
    );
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

test("only a reached write selects the annotation of a local declared without a value", () => {
    const program = compile(`
attr(deprecated("old"), { total: deprecated("field") });
type Old = { total: int32 };
type Other = { total: int32 };
export function read(): int32 {
    let x: Old;
    x = { total: 2 };
    x = { total: 3 };
    return x.total;
}
export function skip(): int32 {
    let x: Old;
    if (false) x = { total: 2 };
    let y: Other;
    y = { total: 3 };
    return y.total;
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

function described(markers, constructors) {
    const source = `import { Tag as Mark } from "labels";
import { attr } from "lang:attributes";
attr(${markers});
class Person { constructor() {} }
export function run(): int32 { return 0; }`;
    const items = constructors.map(([kind, markerRepeatable]) => ({
        id: "labels.Tag." + kind,
        name: "Tag",
        text: `export declare function Tag(value: ${kind}): void;`,
        facts: { markerSite: ["class"], markerRepeatable },
    }));
    const project = projectOf({
        source,
        library: true,
        maps: [["app", "labels", ["reader", "labels"]]],
        libraries: [{ instance: "reader", module: "labels", native: "Labels", content: "1", items }],
    });
    return { source, ...api.checkSource(build(api, project)) };
}

test("the imported marker controls repetition through an alias and defaults to a single use", () => {
    const first = 'Mark("people")',
        second = 'Mark("teams")',
        markers = first + ", " + second;
    const repeated = described(markers, [["string", true]]);
    assert.deepEqual(repeated.diagnostics, []);
    assert.deepEqual(api.subjects(repeated.assembly?.program), ["Person", "Person"]);
    for (const repeat of [undefined, false]) {
        const { source, assembly, diagnostics } = described(markers, [["string", repeat]]);
        const program = assembly?.program ?? null;
        assert.equal(program, null);
        assert.deepEqual(
            diagnostics.map(d => [d.code, d.site.start, d.related.map(site => site.start)]),
            [["ATTR02", source.indexOf(second), [source.indexOf(first)]]],
        );
    }
});

test("marker overloads prefer the default numeric domain independently of declaration order", () => {
    // Only the int32 constructor is repeatable. Picking the other one would refuse the second use.
    const small = ["int16", false],
        preferred = ["int32", true];
    for (const items of [
        [small, preferred],
        [preferred, small],
    ]) {
        const { assembly, diagnostics } = described("Mark(1), Mark(2)", items);
        const program = assembly?.program ?? null;
        assert.deepEqual(diagnostics, []);
        assert.deepEqual(api.subjects(program), ["Person", "Person"]);
    }
    // Neither candidate is the default. Both can represent 1.
    const { source, assembly, diagnostics } = described("Mark(1)", [small, ["uint16", false]]);
    const program = assembly?.program ?? null;
    assert.equal(program, null);
    assert.deepEqual(
        diagnostics.map(d => [d.code, d.site.start]),
        [["ATTR03", source.indexOf("Mark(1)")]],
    );
    assert.match(diagnostics[0].reason, /Tag\(int16\)/);
    assert.match(diagnostics[0].reason, /Tag\(uint16\)/);
});
