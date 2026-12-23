import * as api from "@tsonic/host";
import assert from "node:assert/strict";
import { test } from "node:test";

const count = 300;
const members = [...Array(count).keys()];
const header = members.map(k => `class C${k} { n: int32; constructor() { this.n = ${k}; } }`).join("\n")
    + `\ntype U = ${members.map(k => "C" + k).join(" | ")};\n`;
const cases = (of, body) => of.map(k => `case is<C${k}>: ${body}`).join(" ");

// A nesting of 24 is enough for the program without the cases, and not for one level for each case.
function check(source) {
    const project = api.createProject(false);
    api.limitSource(project, 10, 1000000, 1000000, 100);
    api.limitAnalysis(project, 24, 100000000, 10000);
    api.limitEvaluation(project, 100000, 64, 1000000);
    api.addRoot(project, "app", "a.ts");
    api.addModule(project, "app", "a.ts", Buffer.from(header + source));
    api.nameModule(project, "a.ts", "src/a.ts");
    const { diagnostics, program, limit } = api.checkSource(project);
    return { accepted: program !== null && program !== undefined, limit: limit?.dimension, codes: diagnostics?.map(row => row.code) ?? [] };
}

const accepted = { accepted: true, limit: undefined, codes: [] };

test("a switch over a union with 300 members counts one level", () => {
    const run = `function run(x: U): int32 { switch (x) { ${cases(members, "return x.n;")} } }`;
    const checked = `function last(): int32 { return run(new C${count - 1}()); } const value: int32 = last();
        function same(): boolean { if (value !== ${count - 1}) throw new Error("wrong"); return true; } const right: boolean = same();`;
    assert.deepEqual(check(run + checked + " export function get(): int32 { return right ? value : 0; }"), accepted);
});

test("300 cases can have one body", () => {
    const labels = members.slice(1).map(k => `case is<C${k}>:`).join(" ");
    assert.deepEqual(check(`export function run(x: U): int32 { switch (x) { ${labels} return 1; case is<C0>: return 0; } }`), accepted);
});

test("300 cases in a constructor and in an arrow", () => {
    const holder = body => `export class Holder { n: int32; constructor(x: U) { switch (x) { ${body} } } }`;
    assert.deepEqual(check(holder(cases(members, "this.n = x.n;"))), accepted);
    assert.deepEqual(check(holder(cases(members.slice(1), "this.n = x.n;") + " default: ;")).codes, ["FIELD01"]);
    const arrow = `export function run(x: U): int32 { const f = (y: U): int32 => { switch (y) { ${cases(members, "return y.n;")} } }; return f(x); }`;
    assert.deepEqual(check(arrow), accepted);
});
