import assert from "node:assert/strict";
import { test } from "node:test";
import * as host from "@tsonic/host";
import { inBytes } from "./bytes.mjs";
import { build } from "./current.mjs";
import { projectOf, readCases } from "./read.mjs";

const { api: other, looks } = await inBytes();
const wide = /[^\0-\x7f]/;

// Without the prototypes, which are those of two compilers.
const plain = value => structuredClone(value);
const outcome = (api, project) => plain(api.checkSource(build(api, project)));

test("the place of a limit and of a wanted module counts units of UTF-16 too", () => {
    const text = "/* é€😀 */ import { a } from \"./é\"; export const x: int32 = a;", key = ["app", "entry"];
    const project = { ...projectOf({ source: text, library: true }), roots: [key] };
    for (const api of [host, other]) {
        const { rows } = api.wantedModules(build(api, project));
        assert.deepEqual(rows.map(({ start, end }) => text.slice(start, end)), ['"./é"']);
        const { limit } = api.checkSource(build(api, { ...project, limits: { ...project.limits, nodes: 3 } }));
        const [{ start, end }] = limit.trail;
        assert.ok(start > text.indexOf("*/") && end <= text.length && start < end, start + " " + end);
    }
    const [first, second] = [host, other].map(api => outcome(api, { ...project, limits: { ...project.limits, nodes: 3 } }));
    assert.deepEqual(second, first);
});

// The number of the second name is smaller, and it is the greater one in the units of UTF-16.
const names = ["\u{10400}", "\uff21"], sorted = [...names].reverse();

test("modules, findings and wanted names have the order of their characters on every platform", () => {
    const pair = body => ({
        ...projectOf({ source: "", library: true }),
        modules: names.map((module, position) => {
            const text = "export function fun" + position + "(): int32 { return " + body + "; }";
            return { instance: "app", module, logical: module, path: module, text, bytes: new TextEncoder().encode(text) };
        }),
        roots: names.map(module => ["app", module]),
    });
    const uses = names.map(name => name + "();").join(" ");
    const source = "import { " + names.join(", ") + " } from \"pkg\"; export function run(): void { " + uses + " }";
    const wanted = projectOf({ source, library: true });
    for (const api of [host, other]) {
        const { program } = api.checkSource(build(api, pair("1")));
        assert.deepEqual(api.programModules(program).filter(row => row.instance === "app").map(row => row.module), sorted);
        assert.deepEqual(api.programEntries(program).map(entry => entry.name), ["fun1", "fun0"]);
        assert.deepEqual(api.checkSource(build(api, pair("true"))).diagnostics.map(row => row.site.module), sorted);
        assert.deepEqual(api.wantedModules(build(api, wanted)).rows.map(row => [...row.names]), [sorted]);
    }
});

test("a number in UTF-16 is paid for where the text has to be walked through", () => {
    const source = (count, condition) => "function ok(s: string): boolean { for (let i: int32 = 0; i < 12; i += 1) { if (" + condition
        + ") return false; } return true; } export const answer: boolean = ok(\"" + "é".repeat(count) + "\");";
    const steps = 1000;
    const run = (api, count, condition) => {
        const project = projectOf({ source: source(count, condition), library: true });
        const { program, limit } = api.checkSource(build(api, { ...project, limits: { ...project.limits, evaluationSteps: steps } }));
        return program === null ? limit?.dimension : "accepted";
    };
    for (const far of ["s.at16(4095) === null", "s.offset16(s.end) !== 4096", "s.at16(4294967295) !== null"]) {
        assert.equal(run(host, 4096, far), "accepted", far);
        assert.equal(run(other, 4096, far), "evaluationSteps", far);
    }
    for (const near of ["s.at16(0) === null", "s.offset16(s.start) !== 0"]) {
        for (const api of [host, other]) assert.equal(run(api, 4096, near), "accepted", near);
    }
});

test("the places of a pass cost one walk through each text", () => {
    const many = (count, row) => Array.from({ length: count }, (_, position) => row(position)).join("\n");
    const passes = {
        findings: count => many(count, position => "export function f" + position + "(): int32 { return \"é\"; }"),
        wanted: count => many(count, position => "import { a" + position + " } from \"./é" + position + "\";"),
        published: count => many(count, position => "export function f" + position + "(): string { return \"é\"; }"),
    };
    for (const [name, source] of Object.entries(passes)) {
        const [first, second] = [100, 400].map((count) => {
            const project = projectOf({ source: source(count), library: true });
            const input = build(other, { ...project, limits: { ...project.limits, diagnostics: 1000 } });
            const before = looks.count;
            const answer = name === "wanted" ? other.wantedModules(input).rows : other.checkSource(input).diagnostics;
            assert.equal(answer.length, name === "published" ? 0 : count);
            return looks.count - before;
        });
        assert.ok(second < 5 * first, name + " " + first + " " + second);
    }
});

test("a compiler with texts in UTF-8 gives the same rows and the same program", async () => {
    const wrong = [];
    let count = 0;
    const all = process.env.EVERY_CASE !== undefined;
    for (const { name, content } of await readCases()) {
        const project = projectOf(content);
        if (!all && !project.modules.some(row => wide.test(row.text)) && !wide.test(JSON.stringify(content.libraries ?? null))) continue;
        count += 1;
        try {
            assert.deepEqual(outcome(other, project), outcome(host, project));
        } catch (error) {
            wrong.push(name + " " + error.message.split("\n").slice(0, 12).join("\n"));
        }
    }
    assert.ok(count > 30, String(count));
    assert.deepEqual(wrong, []);
});
