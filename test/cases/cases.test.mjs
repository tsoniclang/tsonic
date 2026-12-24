import assert from "node:assert/strict";
import { test } from "node:test";
import { current } from "./current.mjs";
import { formOf } from "./forms.mjs";
import { intended } from "./intended.mjs";
import { judge } from "./judge.mjs";
import { projectOf, readCases, readFileOfCases, waiting } from "./read.mjs";

const cases = new Map((await readCases()).map(({ name, content }) => [name, content]));

test("the differences of 0.2.0 are those of cases that exist", () => {
    assert.deepEqual([...intended.keys()].filter(name => !cases.has(name)), []);
});

test("a form is the reason only where it stands, and with the code that 0.2.0 gives there", () => {
    const text = "export function run(b: boolean): int32 { switch (b) { } return 1; }\nfunction open() { return 1; }", key = ["app", "entry"];
    const modules = [{ instance: "app", module: "entry", text }], finding = (code, at, module = key) => ({ code, module, start: text.indexOf(at), end: text.indexOf(at) + at.length });
    const of = (was, is = { accepted: ["run"] }) => formOf(modules, { refused: was }, is);
    assert.match(of([finding("SYN06", "switch")]), /section 5/);
    assert.match(of([finding("SYN03", "{ return 1; }")]), /section 8/);
    assert.match(of([finding("BODY02", "b"), finding("SYN06", "switch")], { refused: [finding("BODY02", "b")] }), /section 5/);
    for (const other of [finding("SYN03", "switch"), finding("SYN06", "(b) {"), finding("SYN03", "{ switch"), finding("SYN06", "switch", ["app", "x"])]) {
        assert.equal(of([other]), null);
    }
    assert.equal(of([finding("BODY02", "b"), finding("SYN06", "switch")]), null);
    // The bar of a union in a bound, and not one in another type.
    const union = "function f<T extends int8 | int16>(x: T, y: int8 | null): T { return x; }", bar = at => ({ code: "SYN03", module: key, start: at, end: at + 1 });
    const from = at => formOf([{ instance: "app", module: "entry", text: union }], { refused: [bar(at)] }, { accepted: [] });
    assert.match(from(union.indexOf("|")), /section 9/);
    assert.equal(from(union.lastIndexOf("|")), null);
    assert.equal(formOf(modules, { accepted: ["run"] }, { refused: [] }), null);
});

test("the cases that wait for the loan of a call are still refused", async () => {
    const found = [];
    for (const { name, content } of await readFileOfCases(new URL("corpus/", import.meta.url), waiting)) {
        const { refused } = current.check(projectOf(content));
        if (refused?.length !== 1 || refused[0].code !== "ACCESS03") found.push(name);
    }
    assert.deepEqual(found, []);
});

test("every case has the outcome that it says", async () => {
    const wrong = [];
    for (const [name, content] of cases) {
        const { result, differences } = await judge(current, content);
        if (result !== "agrees") wrong.push(name + " " + result + " " + differences.join("; "));
    }
    assert.deepEqual(wrong, []);
});
