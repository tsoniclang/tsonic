import assert from "node:assert/strict";
import { test } from "node:test";
import { caseAPI as api, emit, links } from "../../support/adapter.mjs";
import { prepared } from "../../../build/project.mjs";
import { parsed } from "../../output/shape.mjs";

// The cases of the frontend belong to its repository. Their calls run there with no backend.
const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
const load = name => import(new URL(name, cases));
const [
    { addedTo, takes },
    { build, compiler },
    { projectOf, readCases },
    { calledCases, everyOutput, part, runCalls },
] = await Promise.all(["added.mjs", "current.mjs", "read.mjs", "runner.mjs"].map(load));

async function agrees(current, cases) {
    const { ran, wrong } = await runCalls(current, cases, { target: "js" });
    assert.deepEqual(wrong, []);
    assert.equal(ran, cases.length);
}

const { checkForms } = await load("evidence/check.mjs");
const taskLosses = new Map([
    [
        "failure/releases/failed-releases:failed-task-in-synchronous-drop",
        [["main", "run"], ["pending"], [361, 387], [377, 386]],
    ],
    ["failure/releases/failed-releases:task-in-drop", [["main"], ["pending"], [247, 248], [232, 241]]],
    ["failure/releases/failed-releases:producer-task-in-drop", [["f", "run"], ["start"], [114, 115], [105, 112]]],
    ["failure/releases/failed-releases:producer-pending-in-drop", [["f", "run"], ["start"], [162, 163], [153, 160]]],
    [
        "concurrency/waiting/sequences:closing-task-sequence-can-fail-1",
        [["f"], ["pau", "main"], [153, 169], [163, 168]],
    ],
    ["ownership/control/departures:l17", [["run"], ["observe"], [131, 143], null]],
    [
        "concurrency/sequences/operand-ends:wait-and-cancel",
        [["run"], ["read", "pause", "readBoth"], [612, 622], [592, 602]],
    ],
    [
        "concurrency/sequences/operand-ends:failed-end-before-offer",
        [
            ["rows", "run"],
            ["read", "pending", "make"],
            [494, 495],
            [479, 488],
        ],
    ],
]);

// The programs above whose own entry point loses the task, with the sites in the source as it is written.
const calledLosses = new Map([
    [
        "failure/releases/failed-releases:failed-task-in-synchronous-drop",
        [
            [354, 380],
            [370, 379],
        ],
    ],
    [
        "concurrency/sequences/operand-ends:wait-and-cancel",
        [
            [591, 601],
            [571, 581],
        ],
    ],
    [
        "concurrency/sequences/operand-ends:failed-end-before-offer",
        [
            [480, 481],
            [465, 474],
        ],
    ],
]);

const withCalls = await calledCases();
const called = withCalls.filter(row => !taskLosses.has(row.name));

test("every called case gives its specified results or its exact JavaScript refusal", async t => {
    await agrees(compiler(api, emit), part(called));
    const refused = withCalls.filter(row => taskLosses.has(row.name));
    assert.deepEqual(refused.map(row => row.name).sort(), [...calledLosses.keys()].sort());
    for (const { name, content } of refused) {
        checkCalledTaskLoss(content, ...calledLosses.get(name));
    }
    t.diagnostic(called.length + " executed, " + refused.length + " refused with both sites checked");
    t.diagnostic(checkForms(withCalls));
});

// STEP=1 takes all cases, and FIRST other ones.
test("JavaScript refuses the described marker at its alias and names the library item", async () => {
    const { describedAttribute } = await load("attributes.mjs");
    const { assembly: program } = describedAttribute(api);
    assert.ok(program);
    const options = api.createOptions(false);
    const choices = api.createChoices();
    api.selectEntry(choices, 0);
    const request = prepared(api, program, choices);
    const { diagnostic, project } = api.emitJavaScript(request, options);
    assert.equal(project, null);
    assert.equal(diagnostic.code, "JS_ATTR");
    assert.equal(diagnostic.message, "JavaScript does not support attribute mapping.Table");
    assert.deepEqual({ ...diagnostic.site }, { instance: "app", source: "entry", start: 88, end: 124 });
});

test("a case with a text added gives the same results", () => {
    const step = Number(process.env.STEP ?? 9),
        first = Number(process.env.FIRST ?? 0);
    return agrees(
        addedTo(compiler(api, emit)),
        called.filter(({ content }) => takes(content)).filter((_, at) => at % step === first),
    );
});

function output(program, positions) {
    const options = api.createOptions(false);
    const choices = api.createChoices();
    for (const position of positions) {
        api.selectEntry(choices, position);
    }
    const { request, issue } = api.prepareJavaScript(program, choices);
    if (issue !== null) {
        // The extra export check can ask for no entries or for different overloads of one name.
        if (issue.reason === "NoLibraryEntry") {
            assert.equal(positions.length, 0);
        } else {
            assert.equal(issue.reason, "Repeated");
            assert.ok(positions.length > 1);
            assert.equal(new Set(positions).size, positions.length);
        }
        return { separate: true };
    }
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
    const { assembly: program } = api.checkSource(
        build(api, projectOf({ source, library: true, ambient: { app: ["lang:all"] } })),
    );
    assert.ok(program);
    const entry = name => api.programEntries(program.program).findIndex(row => row.name === name);
    const current = entry("current"),
        prior = entry("prior"),
        foreign = entry("foreign");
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

function loss({ project, diagnostic }, primary, related) {
    const site = ([start, end]) => ({ instance: "app", source: "entry", start, end });
    assert.equal(project, null);
    assert.equal(diagnostic.code, "JS_ASYNC01");
    assert.deepEqual({ ...diagnostic.site }, site(primary));
    assert.deepEqual(diagnostic.related && { ...diagnostic.related }, related === null ? null : site(related));
    return null;
}

// Opening the library below inserts "export " before each earlier function, shifting both spans by seven for each.
function checkCalledTaskLoss(content, primary, related) {
    const { assembly } = api.checkSource(build(api, projectOf(content)));
    assert.ok(assembly);
    const entries = api.programEntries(assembly.program);
    assert.deepEqual(
        entries.map(entry => entry.name),
        ["run"],
    );
    loss(output(assembly, [0]), primary, related);
}

for (const [name, [lost, others, primary, related]] of taskLosses) {
    test("opening " + name + " exposes the lost task only through " + lost.join(", "), async () => {
        const cases = await readCases([name]);
        const { emitted, wrong } = await everyOutput(api, cases, {
            emit(program, positions) {
                const entries = api.programEntries(program.program);
                const names = positions.map(i => entries[i].name);
                assert.deepEqual(
                    names.filter(n => !lost.includes(n)),
                    others,
                );
                assert.deepEqual(
                    names.filter(n => lost.includes(n)),
                    lost,
                );
                for (const i of positions) {
                    const single = output(program, [i]);
                    if (lost.includes(entries[i].name)) {
                        loss(single, primary, related);
                    } else {
                        assert.equal(single.diagnostic, null);
                        assert.ok(single.project.files.length > 0);
                        for (const file of single.project.files) {
                            parsed(file.text);
                        }
                    }
                }
                return output(program, positions);
            },
            single: () => false,
            check: result => loss(result, primary, related),
        });
        assert.deepEqual(wrong, []);
        assert.equal(emitted, 1);
    });
}

test("the other accepted cases have parseable output for every exported function", async () => {
    const cases = part((await readCases()).filter(row => !taskLosses.has(row.name)));
    const { emitted, wrong } = await everyOutput(api, cases, {
        emit: output,
        single: ({ separate, diagnostic }) => separate || diagnostic?.code === "JS_EXPORT",
        check({ project, diagnostic, internal }) {
            if (diagnostic !== null) {
                return internal ? diagnostic.message + " " + internal.cause.stack : diagnostic.message;
            }
            for (const file of project.files) {
                parsed(file.text);
            }
            return null;
        },
    });
    assert.deepEqual(wrong, []);
    assert.ok(emitted > 0);
});
