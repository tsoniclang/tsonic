import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { test } from "node:test";
import * as host from "../../../compilers/shared/dist/index.js";
import { build, current } from "../../../compilers/shared/test/cases/current.mjs";
import { limits } from "../../../compilers/shared/test/cases/read.mjs";
import { caseProject } from "./cases.mjs";
import { closures, closureText } from "./closures.mjs";
import { chosen, read } from "./catalog.mjs";
import { link } from "./providers.mjs";
import { judge } from "./judge.mjs";
import { cases, observed } from "./observations.mjs";
import { records } from "./execution/workers.mjs";
import { runAll } from "./execution/output.mjs";
import { divided, owners } from "./execution/profile.mjs";
import { counts, costTable, growthTable } from "./execution/report.mjs";
import { samples } from "./samples.mjs";
import { shape, shapeNames, shapeSize } from "./shapes.mjs";
import { variants } from "./variants.mjs";

const made = {
    outcome: { accepted: true },
    output: { files: 1, bytes: 9 },
    exports: [],
    runs: [{ status: 0, output: "1\n", error: null }],
};
test("project checks require every answer, output and successful client", () => {
    const project = {
        name: "one/project",
        ...observed({
            source: "export function f(): int32 { return 1; }",
            library: true,
            accepted: ["f"],
            calls: [{ call: "f", gives: 1 }],
        }),
    };
    const good = { ...made, outcome: { accepted: ["f"] }, runs: [{ status: 0, output: '{"gives":1}\n' }] };
    const result = row => judge(project, row).result;
    assert.equal(result(good), "agree");
    assert.equal(result(undefined), "differ");
    for (const change of [
        { failed: "Expired activation" },
        { outcome: undefined },
        { refused: "JS_EXPORT" },
        { output: undefined },
        { outcome: { accepted: ["g"] } },
        { outcome: { refused: [] } },
        { runs: [] },
        { runs: [...good.runs, ...good.runs] },
        { runs: [{ status: 1, output: good.runs[0].output }] },
        { runs: [{ status: 0, output: "bad" }] },
        { runs: [{ status: 0, output: '{"gives":2}\n' }] },
    ]) {
        assert.equal(result({ ...good, ...change }), "differ", JSON.stringify(change));
    }
    assert.match(costTable([judge(project, undefined), judge(project, good)], true), /one\/project/);
});

test("a missing, extra or displaced finding, changed limit or invalid field fails its project", () => {
    const refusal = { code: "BODY02", start: 0, end: 1, related: [], reason: "expected" };
    for (const [outcome, changes] of [
        [
            { refused: [refusal] },
            [
                { refused: [] },
                { refused: [refusal, refusal] },
                { refused: [{ ...refusal, start: 1 }] },
                { refused: [{ ...refusal, reason: "other" }] },
                { refused: [{ ...refusal, related: [refusal] }] },
            ],
        ],
        [
            { limited: { dimension: "bytes", used: 0, requested: "1" } },
            [{ limited: { dimension: "bytes", used: 0, requested: "2" } }],
        ],
        [{ invalid: { code: "input", field: "root" } }, [{ invalid: { code: "input", field: "module" } }]],
    ]) {
        const project = observed({ source: "x", ...outcome });
        assert.equal(judge(project, { outcome }).result, "agree");
        for (const changed of changes) {
            assert.equal(judge(project, { outcome: changed }).result, "differ");
        }
        assert.equal(judge(project, made).result, "differ");
    }
});

test("a provider is linked once by the selected id and the declared source and symbol", () => {
    const calls = [],
        api = { linkFunction: (...args) => calls.push(args) },
        sites = [{ id: "selected", source: "clock.ts", name: "tick" }];
    const row = { source: "clock.ts", specifier: "./clock.mjs", symbol: "tick" };
    link(api, 1, sites, [row, { ...row, source: "other.ts" }, { ...row, symbol: "other" }]);
    assert.deepEqual(calls, [[1, "selected", "native", "./clock.mjs", "named", "tick"]]);
    for (const rows of [[], [row, row]]) {
        assert.throws(() => link(api, 1, sites, rows), /one project link/);
    }
});

test("an independent observation checks calls and every additional client", () => {
    const content = {
        source: "export function f(): int32 { return 1; }",
        library: true,
        accepted: true,
        calls: [{ call: "f", gives: 1 }],
    };
    const project = observed(content, { "another.mjs": "" });
    const first = { status: 0, output: '{"gives":1}\n' },
        last = { status: 0, output: "" };
    const observe = runs => judge(project, { ...made, runs }).text;
    assert.equal(observe([first, last]), null);
    assert.match(observe([first]), /expected 2 client results/);
    assert.match(observe([first, { ...last, status: 1 }]), /client 2 failed/);
    assert.match(observe([{ ...first, output: '{"gives":2}\n' }, last]), /call 1 f/);
});

test("a wrong acceptance takes precedence over a failing client or missing output", async () => {
    const project = await read(closures(), "closures/2");
    const wrong = { ...made, outcome: { accepted: ["run"] }, runs: [{ status: 1 }] };
    assert.equal(judge(project, wrong).text, "expected a refusal");
    assert.equal(judge(project, { ...wrong, output: undefined }).text, "expected a refusal");
});

test("the catalog keeps all fixed seeds and checks each of the four calls", async () => {
    const projects = closures();
    assert.equal(projects.size, 1000);
    const rows = [...projects.values()].map(make => make());
    const refused = rows.filter(
        project => judge(project, { outcome: { refused: [{ code: "LOAN02" }] } }).result === "agree",
    );
    assert.equal(refused.length, 365);
    for (const row of [
        made,
        { failed: "no result" },
        { outcome: { limited: {} } },
        { outcome: { refused: [] } },
        { outcome: { refused: [{ code: "LOAN02" }] }, output: made.output },
    ]) {
        assert.equal(judge(refused[0], row).result, "differ");
    }
    const project = await read(projects, "closures/1");
    assert.equal(project.modules[0].bytes.toString(), closureText(1));
    // Seed 1 reads p.n twice, leaves p unchanged and returns 3a from f.
    const expected = [102, 102, 607, 607];
    const check = numbers =>
        judge(project, { ...made, runs: [{ status: 0, output: numbers.join("\n") + "\n" }] }).result;
    assert.equal(check(expected), "agree");
    for (const [i, n] of expected.entries()) {
        assert.equal(check(expected.with(i, n + 1)), "differ");
    }
    assert.equal(check(expected.slice(1)), "differ");
    assert.equal(check([...expected, 1]), "differ");
});

test("every case and the example program are projects, and names choose groups and files", async () => {
    const projects = new Map([...(await cases()), ...samples()]),
        names = [...projects.keys()];
    assert.deepEqual(chosen(names, ["examples"]), ["examples/main"]);
    assert.ok(chosen(names, ["cases/numbers"]).length > 100);
    assert.throws(() => chosen(names, ["examples/mai"]), /No such project/);
    for (const name of [
        ...chosen(names, ["examples"]),
        "cases/failure/releases/order:owners-end-between-error-handler",
    ]) {
        const { modules, roots, files, runs } = await projects.get(name)();
        assert.ok(modules.length > 0 && roots.length > 0, name);
        for (const { arguments: words } of runs) {
            assert.ok(files[words[0]] !== undefined || words[0].startsWith("out/"), name);
        }
    }
});

test("the text in front of a source moves the places of the applications, and none in a text of code", async () => {
    const projects = await variants(["variants", "budgets"]);
    for (const name of [
        "code/text-positions:two-wrappers-behind-astral-text",
        "code/findings:a-related-place-in-the-text",
    ]) {
        const project = projects.get("variants/" + name)();
        assert.equal(project.limits.bytes, limits.bytes);
        assert.equal(project.checkOutcome(current.check(project)), null, name);
        const short = projects.get("budgets/" + name)();
        assert.equal(short.limits.bytes, project.modules[0].bytes.length - 1);
        assert.equal(short.checkOutcome(current.check(short)), null, name);
    }
});

// A shape with a mistake would measure the refusal.
test("every shape is a correct program, except the one with findings", () => {
    for (const name of shapeNames) {
        assert.ok(shapeSize(name) > 0);
        const result = host.checkSource(build(host, shape(name, 10)));
        assert.deepEqual([result.issue, result.limit], [null, null], name);
        assert.deepEqual(
            result.diagnostics.map(row => row.code),
            name === "findings" ? Array(10).fill("BODY02") : [],
            name,
        );
    }
});

test("a module belongs to the file with all its functions, and a sample to the first stage on its stack", () => {
    const sources = [
        { stage: "base", names: new Set(["same"]) },
        { stage: "verify", names: new Set(["walk", "same"]) },
        { stage: "names", names: new Set(["bind"]) },
    ];
    const text = names => names.map(name => "function " + name + "() {}").join("\n");
    const stageOf = owners(
        [
            { path: "m0.mjs", text: text(["same", "$function1"]) },
            { path: "m1.mjs", text: text(["walk", "same$2"]) },
            { path: "m2.mjs", text: text(["$function2"]) },
            { path: "m3.mjs", text: text(["walk_1", "same_2"]) },
        ],
        sources,
    );
    assert.deepEqual(
        [...stageOf],
        [
            ["m0.mjs", "base"],
            ["m1.mjs", "verify"],
            ["m3.mjs", "verify"],
        ],
    );
    const equalLeaves = [
        { id: 1, callFrame: { url: "file:///x/verify/a.mjs", functionName: "walk" } },
        { id: 2, callFrame: { url: "file:///x/lower/a.mjs", functionName: "walk" } },
    ];
    assert.deepEqual(
        divided(
            { nodes: equalLeaves, samples: [1, 2], timeDeltas: [1000, 2000] },
            new Map([
                ["file:///x/verify/a.mjs", "verify"],
                ["file:///x/lower/a.mjs", "lower"],
            ]),
        ),
        { verify: 1, lower: 2 },
    );
    const node = (id, functionName, url, children) => ({ id, callFrame: { functionName, url }, children });
    const nodes = [
        node(1, "(root)", "", [2, 4, 5]),
        node(2, "walk", "file:///x/m1.mjs", [3]),
        node(3, "same", "file:///x/m0.mjs"),
        node(4, "same", "file:///x/m0.mjs"),
        node(5, "(garbage collector)", ""),
    ];
    assert.deepEqual(divided({ nodes, samples: [2, 3, 4, 5], timeDeltas: [1000, 2000, 3000, 4000] }, stageOf), {
        verify: 3,
        other: 3,
        "garbage collection": 4,
    });
});

test("growth is judged on the last doubling, and only where it can be measured", () => {
    const row = verify => ({ outcome: { accepted: true }, stages: { names: 10, verify } });
    const text = growthTable([
        { name: "square 5", results: [2, 8, 32, 128].map(row) },
        { name: "small 5", results: [1, 1, 1, 4].map(row) },
    ]);
    assert.match(text, /square 5 .* 1\.72 !\s+verify 2\.0 \(128\)/);
    assert.match(text, /small 5 .*-/);
    assert.match(counts([{ name: "a/b", result: "agree" }]), /a\s+1\s+0/);
});

test("only LF ends a worker result, including across chunks and before a truncated result", () => {
    const rows = [
        { name: "one", output: "a\u2028b\u2029c" },
        { name: "two", output: "\n" },
    ];
    const stream = rows.map(row => JSON.stringify(row) + "\n").join("") + '{"name":"lost"';
    for (let i = 0; i <= stream.length; i += 1) {
        const found = [],
            receive = records(row => found.push(row));
        receive(stream.slice(0, i));
        receive(stream.slice(i));
        assert.deepEqual(found, rows);
    }
});

test("an output runs with the files beside it, and the name of the first module is filled in", async () => {
    await mkdir(".temp", { recursive: true });
    const folder = await mkdtemp(resolve(".temp/output-"));
    await mkdir(join(folder, "out"));
    await writeFile(
        join(folder, "out/manifest.json"),
        JSON.stringify({ exports: [{ name: "f", module: "module7.mjs" }] }),
    );
    await writeFile(join(folder, "out/module7.mjs"), "export const f = () => 42;\n");
    const files = {
        "a.mjs": 'import { f } from "./out/@entry"; console.log(f());',
        "b.mjs": 'throw new RangeError("no");',
    };
    const runs = await runAll(folder, { files, runs: [{ arguments: ["a.mjs"] }, { arguments: ["b.mjs"] }] });
    assert.deepEqual(runs, [
        { status: 0, output: "42\n", error: null },
        { status: 1, output: "", error: "RangeError: no" },
    ]);
});

test("a project observes each result in call order, including tasks and failures", async () => {
    await mkdir(".temp", { recursive: true });
    const folder = await mkdtemp(resolve(".temp/client-"));
    await mkdir(join(folder, "out"));
    const entries = ["value", "task", "fail", "other", "nothing"].map(name => ({ name, module: "module0.mjs" }));
    await writeFile(
        join(folder, "out/module0.mjs"),
        `
        let state = 0;
        export function value(n) { return state + n; }
        export function task() {
            return { take(receive) { queueMicrotask(() => receive({ ok: true, value: ++state })); } };
        }
        export function fail() { throw new Error("ZeroDivisor"); }
        export function other() { throw new Error("constructor"); }
        export function nothing() {}
    `,
    );
    const calls = [
        { call: "task", gives: 1 },
        { call: "value", with: [41] },
        { call: "fail" },
        { call: "other" },
        { call: "nothing" },
    ];
    const project = caseProject({ library: true, source: "", calls });
    await writeFile(join(folder, "out/manifest.json"), JSON.stringify({ exports: entries }));
    const [run] = await runAll(folder, project);
    assert.equal(run.status, 0, run.error);
    assert.deepEqual(
        run.output
            .trimEnd()
            .split("\n")
            .map(line => JSON.parse(line)),
        [{ gives: 1 }, { gives: 42 }, { throws: "ZeroDivisor" }, { throws: "constructor" }, {}],
    );
    await writeFile(join(folder, "out/manifest.json"), JSON.stringify({ entries }));
    await assert.rejects(runAll(folder, project), /Missing exports/);
    const other = caseProject({ library: true, source: "", calls: [{ call: "task", gives: 2 }, ...calls.slice(1)] });
    assert.deepEqual(project.files, other.files);
});

test("a number always selects the same program with closures", () => {
    const texts = Array.from({ length: 200 }, (_, seed) => closureText(seed + 1));
    assert.deepEqual(
        texts,
        texts.map((_, seed) => closureText(seed + 1)),
    );
    for (const part of ["move((): void", "twice(", "with2(", "for (let", "s += eat(move("]) {
        assert.ok(texts.filter(text => text.split("\n").at(-2).includes(part)).length > 20, part);
    }
});
