import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { addedTo } from "./added.mjs";
import { compare } from "./comparison/compare.mjs";
import { formOf } from "./comparison/forms.mjs";
import { projectOf, readFileOfCases } from "./read.mjs";
import { comparableFields } from "./released.mjs";
import { textOf } from "./text.mjs";

async function readRules(...groups) {
    await mkdir(".temp", { recursive: true });
    const folder = await mkdtemp(".temp/case-reader-");
    const rules = groups.map((cases, i) => ({ rule: "rule " + i, cases }));
    const path = join(folder, "probe.json");
    await writeFile(path, JSON.stringify({ rules }));
    return readFileOfCases(pathToFileURL(folder + "/"), "probe");
}

test("a case name is unique across rules of one file", async () => {
    const first = { name: "one", source: "", accepted: [] };
    const second = { ...first, name: "two" };
    const rows = await readRules([first], [second]);
    assert.deepEqual(rows.map(row => row.name), ["probe:one", "probe:two"]);
    await assert.rejects(readRules([first], [first]), /probe:one: second case with this name/);
});

test("the case reader rejects unknown fields and requires one input and one expectation", async () => {
    const base = { name: "one", source: "", accepted: [] };
    for (const [fields, reason] of [
        [{ misspelled: true }, /unknown field misspelled/],
        [{ accepted: undefined, refused: [{ spellingError: "typo" }] }, /unknown detail spellingError/],
        [{ limits: { calls: 2 } }, /unknown limit calls/],
        [{ cuts: ["calls"] }, /unknown limit calls/],
        [{ accepted: undefined }, /needs one expectation/],
        [{ refused: [] }, /needs one expectation/],
        [{ source: undefined }, /needs a source or modules/],
        [{ modules: [] }, /needs a source or modules/],
        [{ calls: [] }, /calls need an accepted library/],
        [{ library: true, calls: [{ call: "absent" }] }, /calls absent/],
        [{ accepted: ["f"], library: true, calls: [{ call: "f", evaluation: "other" }] }, /unknown evaluation code other/],
    ]) await assert.rejects(readRules([{ ...base, ...fields }]), reason);
});

test("the case reader checks excerpts of the finding, related places and applications", async () => {
    const source = "🙂" + "a".repeat(41) + "!";
    const site = { at: "!", start: 43, end: 44 };
    const row = { code: "BODY04", at: "a".repeat(40) + "…", start: 2, end: 43,
        related: [site], applications: [{ ...site, name: "make" }] };
    const read = fields => readRules([{ name: "one", source, refused: [{ ...row, ...fields }] }]);
    assert.equal((await read({})).length, 1);
    await assert.rejects(read({ at: "a".repeat(41) }), /wrong text at 2/);
    await assert.rejects(read({ related: [{ ...site, at: "?" }] }), /wrong text at 43/);
    await assert.rejects(read({ applications: [{ ...site, name: "make", at: "?" }] }), /wrong text at 43/);
});

test("turn and boundary add a module only to a single source", async () => {
    const modules = [{ instance: "app", module: "entry", text: "" }, { instance: "app", module: "extra", text: "" }];
    for (const field of ["turn", "boundary"]) {
        const base = { name: field, accepted: [], [field]: true };
        const [row] = await readRules([{ ...base, source: "" }]);
        const project = projectOf(row.content);
        assert.deepEqual(project.modules.map(m => [m.instance, m.module]), [["app", "entry"], ["app", field]]);
        await assert.rejects(readRules([{ ...base, modules }]), /needs true and a single source/);
    }
});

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
