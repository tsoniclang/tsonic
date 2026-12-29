import assert from "node:assert/strict";
import { test } from "node:test";
import * as host from "@tsonic/host";
import { inBytes } from "./bytes.mjs";
import { build } from "./current.mjs";
import { limits, projectOf, readCases } from "./read.mjs";

const { api: other, looks } = await inBytes();
const wide = /[^\0-\x7f]/;

// Without the prototypes, which are those of two compilers.
const plain = value => structuredClone(value);
const outcome = (api, project) => plain(api.checkSource(build(api, project)));

test("the place of a limit and of a wanted module counts units of UTF-16 too", () => {
    const text = '/* é€😀 */ import { a } from "./é"; export const x: int32 = a;',
        key = ["app", "entry"];
    const project = { ...projectOf({ source: text, library: true }), roots: [key] };
    for (const api of [host, other]) {
        const { rows } = api.wantedModules(build(api, project));
        assert.deepEqual(
            rows.map(({ start, end }) => text.slice(start, end)),
            ['"./é"'],
        );
        const { limit } = api.checkSource(build(api, { ...project, limits: { ...project.limits, nodes: 3 } }));
        const [{ start, end }] = limit.trail;
        assert.ok(start > text.indexOf("*/") && end <= text.length && start < end, start + " " + end);
    }
    const [first, second] = [host, other].map(api =>
        outcome(api, { ...project, limits: { ...project.limits, nodes: 3 } }),
    );
    assert.deepEqual(second, first);
});

// The number of the second name is smaller, and it is the greater one in the units of UTF-16.
const names = ["\u{10400}", "\uff21"],
    sorted = [...names].reverse();

test("modules, findings and wanted names have the order of their characters on every platform", () => {
    const pair = body => ({
        ...projectOf({ source: "", library: true }),
        modules: names.map((module, position) => {
            const text = "export function fun" + position + "(): int32 { return " + body + "; }";
            return {
                instance: "app",
                module,
                logical: module,
                path: module,
                text,
                bytes: new TextEncoder().encode(text),
            };
        }),
        roots: names.map(module => ["app", module]),
    });
    const uses = names.map(name => name + "();").join(" ");
    const source = "import { " + names.join(", ") + ' } from "pkg"; export function run(): void { ' + uses + " }";
    const wanted = projectOf({ source, library: true });
    for (const api of [host, other]) {
        const program = api.checkSource(build(api, pair("1"))).assembly?.program ?? null;
        assert.deepEqual(
            api
                .programModules(program)
                .filter(row => row.instance === "app")
                .map(row => row.module),
            sorted,
        );
        assert.deepEqual(
            api.programEntries(program).map(entry => entry.name),
            ["fun1", "fun0"],
        );
        assert.deepEqual(
            api.checkSource(build(api, pair("true"))).diagnostics.map(row => row.site.module),
            sorted,
        );
        assert.deepEqual(
            api.wantedModules(build(api, wanted)).rows.map(row => [...row.names]),
            [sorted],
        );
    }
});

test("joining text charges a step for each full 64 native units", () => {
    function cost(api, value) {
        const source = `function join(s: string): string { return "x" + s; }
            export const answer = join(${JSON.stringify(value)});`;
        const input = projectOf({ source, library: true });
        function fits(evaluationSteps) {
            const limits = { ...input.limits, evaluationSteps };
            const result = api.checkSource(build(api, { ...input, limits }));
            assert.deepEqual(
                result.diagnostics.map(row => row.code),
                [],
            );
            if (result.assembly !== null) {
                return true;
            }
            assert.equal(result.limit?.dimension, "evaluationSteps");
            return false;
        }
        let low = 0,
            high = 1024;
        assert.ok(fits(high));
        while (low + 1 < high) {
            const mid = (low + high) >>> 1;
            if (fits(mid)) {
                high = mid;
            } else {
                low = mid;
            }
        }
        return high;
    }
    for (const [api, width] of [
        [host, 1],
        [other, 2],
    ]) {
        const base = cost(api, "a");
        for (const n of [31, 32, 63, 64, 65, 128]) {
            assert.equal(cost(api, "a".repeat(n)) - base, Math.floor(n / 64));
            assert.equal(cost(api, "é".repeat(n)) - base, Math.floor((n * width) / 64));
        }
    }
});

test("the places of a pass cost one walk through each text", () => {
    const many = (count, row) => Array.from({ length: count }, (_, position) => row(position)).join("\n");
    const passes = {
        findings: count => many(count, position => "export function f" + position + '(): int32 { return "é"; }'),
        wanted: count => many(count, position => "import { a" + position + ' } from "./é' + position + '";'),
        published: count => many(count, position => "export function f" + position + '(): string { return "é"; }'),
    };
    for (const [name, source] of Object.entries(passes)) {
        const [first, second] = [100, 400].map(count => {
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

test("a question for wanted modules walks only through the files that still want one", () => {
    const pathOf = position => "m" + String(position).padStart(4, "0") + ".ts";
    // Each file asks for the next one, and only the last one of them has no answer yet.
    const chain = count => {
        const project = other.createProject(false),
            before = looks.count;
        other.limitSource(project, limits.modules, limits.bytes, limits.nodes, limits.diagnostics);
        other.limitAnalysis(project, limits.depth, limits.work, limits.instances);
        other.limitEvaluation(project, limits.evaluationSteps, limits.evaluationFrames, limits.evaluationBytes);
        other.addRoot(project, "app", pathOf(0));
        for (let position = 0; position < count; position += 1) {
            const address = '"./' + pathOf(position + 1).slice(0, -3) + '"';
            const text = "/* " + "é".repeat(500) + " */ export { value } from " + address + ";";
            other.addModule(project, "app", pathOf(position), new TextEncoder().encode(text));
            const { rows } = other.wantedModules(project);
            assert.deepEqual(
                rows.map(({ module, path, start, end }) => [module, path, text.slice(start, end)]),
                [[pathOf(position), pathOf(position + 1), address]],
            );
        }
        return looks.count - before;
    };
    const first = chain(32),
        second = chain(128);
    assert.ok(second < 5 * first, first + " " + second);
});

test("a compiler with texts in UTF-8 gives the same rows and the same program", async () => {
    const wrong = [];
    let count = 0;
    const all = process.env.EVERY_CASE !== undefined;
    for (const { name, content } of await readCases()) {
        const project = projectOf(content);
        if (
            !all &&
            !project.modules.some(row => wide.test(row.text)) &&
            !wide.test(JSON.stringify(content.libraries ?? null))
        ) {
            continue;
        }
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
