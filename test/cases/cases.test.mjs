import assert from "node:assert/strict";
import { test } from "node:test";
import * as api from "@tsonic/javascript";
import { emit, links } from "../support/adapter.mjs";
import { prepared } from "../../scripts/project.mjs";
import { parsed } from "../output/shape.mjs";

// The cases of the frontend belong to its repository. Their calls run there with no backend.
const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const load = name => import(new URL(name, cases));
const [{ addedTo, takes }, { build, compiler }, { projectOf, readCases }, { calledCases, everyOutput, runCalls }] =
    await Promise.all(["added.mjs", "current.mjs", "read.mjs", "runner.mjs"].map(load));

async function agrees(current, cases) {
    const { ran, wrong } = await runCalls(current, cases);
    assert.deepEqual(wrong, []);
    assert.equal(ran, cases.length);
}

const { checkForms } = await load("evidence/check.mjs");
const called = await calledCases();

test("the output of every case that the frontend accepts as written gives the results of its calls", async t => {
    await agrees(compiler(api, emit), called);
    t.diagnostic(checkForms(called));
});

// STEP=1 takes all cases, and FIRST other ones.
test("JavaScript refuses the described marker at its alias and names the library item", async () => {
    const { describedAttribute } = await load("attributes.mjs");
    const { program } = describedAttribute(api);
    assert.ok(program);
    const options = api.createOptions(false);
    const choices = api.createChoices();
    api.selectEntry(choices, 0);
    const request = prepared(api, program, choices);
    const { diagnostic, project } = api.emitJavaScript(request, options);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "JS_ATTR");
    assert.equal(diagnostic.message, "JavaScript does not support attribute mapping.Table");
    assert.deepEqual({ ...diagnostic.site }, { instance: "app", source: "entry", start: 48 });
});

test("a case with a text added gives the same results", () => {
    const step = Number(process.env.STEP ?? 9), first = Number(process.env.FIRST ?? 0);
    return agrees(addedTo(compiler(api, emit)), called.filter(({ content }) => takes(content)).filter((_, at) => at % step === first));
});

function output(program, positions) {
    const options = api.createOptions(false);
    const choices = api.createChoices();
    for (const position of positions) api.selectEntry(choices, position);
    const request = prepared(api, program, choices);
    links(request, options);
    return api.emitJavaScript(request, options);
}

test("only selected declarations supply markers, even when two aliases share a layout", () => {
    const source = [
        'attr(deprecated("old storage"));',
        "type Old = { x: int32 };",
        "type New = { x: int32 };",
        "export function current(row: New): int32 { return row.x; }",
        "export function prior(row: Old): int32 { return row.x; }",
        'attr(cname("foreign"));',
        "export function foreign(): int32 { return 1; }",
    ].join("\n");
    const { program } = api.checkSource(build(api, projectOf({ source, library: true })));
    assert.ok(program);
    const entry = name => api.programEntries(program).findIndex(row => row.name === name);
    const current = entry("current"), prior = entry("prior"), foreign = entry("foreign");
    for (const positions of [[current], [prior], [prior, current], [current, prior]]) {
        const { diagnostic, project } = output(program, positions);
        assert.equal(diagnostic, null);
        const text = project.files.map(file => file.text).join("\n");
        assert.equal(text.split("@deprecated old storage").length - 1, Number(positions.includes(prior)));
    }
    for (const positions of [[foreign], [foreign, current], [current, foreign]]) {
        const { diagnostic, project } = output(program, positions);
        assert.equal(project, null);
        assert.equal(diagnostic.code, "JS_ATTR");
        assert.equal(diagnostic.site.start, source.indexOf("cname"));
    }
});

const failingHook = "failure/results/replaced-values:a-failing-instance-that-nobody-asks-for";

test("opening the unused factory exposes its hook's dropped task only when selected", async () => {
    const cases = await readCases([failingHook]);
    const { emitted, wrong } = await everyOutput(api, cases, {
        emit(program, positions) {
            const entries = api.programEntries(program);
            const run = positions.find(i => entries[i].name === "run");
            const unused = positions.find(i => entries[i].name === "unused");
            assert.ok(run !== undefined && unused !== undefined);
            const single = output(program, [run]);
            assert.equal(single.diagnostic, null);
            assert.ok(single.project.files.length > 0);
            for (const file of single.project.files) parsed(file.text);
            return output(program, positions);
        },
        single: () => false,
        check({ project, diagnostic }) {
            assert.equal(project, null);
            assert.equal(diagnostic.code, "JS_ASYNC01");
            assert.deepEqual({ ...diagnostic.site }, { instance: "app", source: "entry", start: 343 });
            assert.deepEqual({ ...diagnostic.related }, { instance: "app", source: "entry", start: 334 });
            return null;
        },
    });
    assert.deepEqual(wrong, []);
    assert.equal(emitted, 1);
});

test("the other accepted cases have parseable output for every exported function", async () => {
    const cases = (await readCases()).filter(row => row.name !== failingHook);
    const { emitted, wrong } = await everyOutput(api, cases, {
        emit: output,
        single: ({ diagnostic }) => diagnostic?.code === "JS_EXPORT",
        check({ project, diagnostic }) {
            if (diagnostic !== null) return diagnostic.message;
            for (const file of project.files) parsed(file.text);
            return null;
        },
    });
    assert.deepEqual(wrong, []);
    assert.ok(emitted > 0);
});
