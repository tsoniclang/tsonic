import assert from "node:assert/strict";
import { test } from "node:test";
import { addedTo } from "./added.mjs";
import { compare } from "./comparison/compare.mjs";
import { formOf } from "./comparison/forms.mjs";
import { projectOf } from "./read.mjs";
import { comparableFields } from "./released.mjs";
import { textOf } from "./text.mjs";

test("a repeated part accepts source lines and substitutes the position in each", () => {
    const repeat = ["a{i}", "b{i+1}", "c{2-i}"];
    assert.equal(textOf({ parts: [{ repeat, times: 2 }] }), "a0\nb1\nc2a1\nb2\nc1");
});

test("repeating a module preserves forms, source lines and declaration facts", () => {
    const repeat = {
        instance: "app", module: "m{i}", form: true, text: ["export declare function f{i}(): int32;", ""],
        named: [{ name: "f{i}", id: "m{i}#f{i}", facts: { fails: false, inputs: [] } }],
    };
    const { modules } = projectOf({ modules: [{ repeat, times: 2 }] });
    assert.equal(modules.length, 2);
    for (const [i, row] of modules.entries()) {
        assert.equal(row.module, "m" + i);
        assert.equal(row.form, true);
        assert.equal(row.text, "export declare function f" + i + "(): int32;\n");
        assert.equal(row.bytes.toString(), row.text);
        assert.equal(row.said, row.text);
        assert.deepEqual(row.named, [{ name: "f" + i, id: "m" + i + "#f" + i, facts: { fails: false, inputs: [] } }]);
    }
});

test("a comma in a module key cannot change the source of a finding", () => {
    const a = ["p,q", "r"], b = ["p", "q,r"];
    const text = "export function g(): int32 { switch (true) { default: return 1; } }";
    const modules = [{ instance: a[0], module: a[1], text },
        { instance: b[0], module: b[1], text: "export function f(): int32 { return missing; }" }];
    const start = text.indexOf("switch");
    const row = { code: "SYN06", module: b, start, end: start + 6, related: [] };
    assert.equal(formOf(modules, { refused: [row] }, { accepted: [] }), null);
    assert.match(formOf(modules, { refused: [{ ...row, module: a }] }, { refused: [row] }), /section 5/);
    const project = projectOf({ modules: [{ ...modules[0], text: "export function g(): void {}" }, modules[1]], roots: [a, b] });
    const outcome = { refused: [row] };
    assert.deepEqual(addedTo({ check: () => outcome }).check(project), outcome);
});

test("a current result must give every requested diagnostic detail", () => {
    const project = projectOf({ source: "x" });
    const rejected = { code: "BODY04", start: 0, end: 1, related: [] };
    const expected = { refused: [{ ...rejected, actualSource: "X<-1>", reason: "no copy", spelling: "x" }] };
    assert.equal(compare(project, expected, { refused: [rejected] }).length, 3);
    const old = comparableFields(expected);
    assert.deepEqual(compare(project, old, { refused: [{ ...rejected, spelling: "x" }] }), []);
    assert.equal(compare(project, old, { refused: [rejected] }).length, 1);
    assert.equal(expected.refused[0].actualSource, "X<-1>");
    assert.deepEqual(compare(project, expected, expected), []);
});
