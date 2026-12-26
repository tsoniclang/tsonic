import assert from "node:assert/strict";
import { before, test } from "node:test";
import { nameAll } from "../../../bootstrap/statements.mjs";
import { compileClient } from "../build.mjs";

let api;
before(async () => { api = await compileClient("test/program/entry/externals.tsonic.ts", { roots: ["src/index.ts"] }); });

const range = count => Array.from({ length: count }, (_, i) => i);
const whole = { fails: false, thread: "any", requires: "nothing" };

// The rows of a program with one file of external functions: the text of each application, and how often it is a value.
function rowsOf(native, inputs, entry) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 100000, 100);
    api.limitAnalysis(project, 128, 100000000, 1000);
    api.limitEvaluation(project, 10000, 128, 100000);
    api.addModule(project, "app", "entry.ts", Buffer.from(entry));
    api.addModule(project, "app", "native.ts", Buffer.from(native));
    nameAll(api, project, { instance: "app", module: "native.ts" }, native, Object.entries(inputs).map(([name, inputs]) =>
        ({ id: "native#" + name, name, facts: { ...whole, inputs } })));
    api.addRoot(project, "app", "entry.ts");
    const result = api.checkSource(project);
    assert.deepEqual([...result.diagnostics].map(row => [row.code, row.site.line, row.site.column]), []);
    assert.ok(result.program, JSON.stringify([result.issue, result.limit]));
    const program = result.program;
    return range(api.externalCount(program)).map(i => {
        const actuals = range(api.argumentCount(program, i)).map(slot => api.argumentText(program, i, slot)).join(", ");
        const inputs = range(api.inputCount(program, i)).map(slot => api.inputText(program, i, slot)).join(", ");
        assert.equal(api.externalLink(program, i), "native#" + api.externalName(program, i));
        assert.equal(api.externalOwner(program, i), null);
        return api.externalName(program, i) + "<" + actuals + ">(" + inputs + "): " + api.resultText(program, i)
            + (api.externalEnds(program, i) ? "" : ", never ends") + (api.valueCount(program, i) > 0 ? ", a value" : "");
    });
}

const native = `export declare function make<T>(): T;
export declare function same<T>(x: owned<T>): T;
export declare function size<T>(): int32;
export declare function plain(n: int32): int32;
`;
const inputs = { make: [], same: [{ keeps: false, escapes: "result" }], size: [], plain: [{}] };
const names = 'import { make, same, size, plain } from "./native.ts";\n';

test("an external operation has one row for each application, in the order of first use", () => {
    assert.deepEqual(rowsOf(native, inputs, names + `
class Point { x: int32; constructor(x: int32) { this.x = x; } }
export function run(): int32 {
    const text = make<string>();
    const n = make<int32>() + make<int32>() + same(1);
    return n + size<int32>() + size<Point>() + same(new Point(n)).x;
}
`), ["make<string>(): string", "make<int32>(): int32", "same<int32>(int32): int32", "size<int32>(): int32", "size<Point>(): int32",
        "same<Point>(Point): Point"]);
});

test("a generic function gives its types to the external operations that it calls", () => {
    assert.deepEqual(rowsOf(native, inputs, names + `
function wrap<T>(x: owned<T>): T { return same<T>(move(x)); }
function use(f: (n: int32) => int32): int32 { return f(1); }
function each<T>(): int32 { return use((n) => size<T>()) + use(plain); }
export function run(): int32 { const text = wrap("a"); return wrap(1) + each<string>() + same(2); }
`).sort(), ["plain<>(int32): int32, a value", "same<int32>(int32): int32", "same<string>(string): string", "size<string>(): int32"]);
});

test("the contract of an application says whether it can end", () => {
    assert.deepEqual(rowsOf(native, inputs, names + "export function run(): int32 { make<never>(); }"), ["make<never>(): never, never ends"]);
});
