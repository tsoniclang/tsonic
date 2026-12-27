import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { test } from "node:test";
import * as host from "@tsonic/host";
import { build, current } from "../cases/current.mjs";
import { limits } from "../cases/read.mjs";
import { caseProject, cases } from "./cases.mjs";
import { closureText } from "./closures.mjs";
import { chosen, read } from "./catalog.mjs";
import { projectOfCommand } from "./command.mjs";
import { entryFor } from "./intended.mjs";
import { judge } from "./judge.mjs";
import { observed } from "./observations.mjs";
import { runAll } from "./execution/output.mjs";
import { divided, owners } from "./execution/profile.mjs";
import { counts, growthTable } from "./execution/report.mjs";
import { recorded } from "./recorded.mjs";
import { samples } from "./samples.mjs";
import { shape, shapeNames, shapeSize } from "./shapes.mjs";
import { variants } from "./variants.mjs";

const made = { outcome: { accepted: true }, output: { files: 1, bytes: 9 }, exports: [], runs: [{ status: 0, output: "1\n", error: null }] };
const known = "known", crash = { error: "Lost place", reason: "known" };
const finding = (code, start) => ({ code, module: ["app", "a"], start, end: start + 1, related: [], expected: null });

test("the same catalog selects the sources for a comparison and a compiler measurement", async () => {
    const ordinary = { modules: [{ text: "const a = 1;" }] };
    const present = { modules: [{ named: true, text: "export function f(): void;" }] };
    const projects = new Map([
        ["old", () => ordinary],
        ["new", () => present],
        ["both", () => ({ ...present, released: ordinary })],
    ]);
    assert.deepEqual(await read(projects, "old", "released"), { name: "old", ...ordinary });
    assert.equal(await read(projects, "new", "released"), null);
    assert.deepEqual(await read(projects, "both", "released"), { name: "both", ...ordinary });
    assert.deepEqual((await read(projects, "both", "rebuilt")).modules, present.modules);
});

test("a recorded client uses the manifest field of its compiler", async () => {
    const base = resolve(".temp");
    await mkdir(base, { recursive: true });
    const folder = await mkdtemp(join(base, "replay-"));
    const corpus = join(folder, "test/replay/corpus");
    await mkdir(corpus, { recursive: true });
    const script = 'const entries = JSON.parse(readFileSync(new URL("./out/manifest.json", import.meta.url), "utf8")).entries;\nconst pairs = Object.entries({});\n';
    await writeFile(join(corpus, "sample.json"), JSON.stringify({
        arguments: ["--out", "out", "--library", "src.ts", "--export", "f"],
        files: { "src.ts": "export function f(): void {}", "run1.mjs": script },
        runs: [{ arguments: ["run1.mjs"] }],
    }));
    const projects = await recorded(folder);
    const now = await read(projects, "recorded/sample", "current");
    assert.equal(now.files["run1.mjs"], script.replace(".entries;", ".exports;"));
    const released = await read(projects, "recorded/sample", "released");
    assert.equal(released.files["run1.mjs"], script);
});

test("a result is one of five, and the first difference is named", () => {
    assert.equal(judge(made, made, undefined).result, "agree");
    for (const listed of [undefined, known, crash]) {
        assert.deepEqual(judge({ failed: "Error: Other" }, made, listed), { result: "not comparable", text: "Error: Other" });
        assert.deepEqual(judge({ failed: "Error: Lost place" }, { failed: "Error: x" }, listed), { result: "differ", text: "Error: x" });
    }
    assert.equal(judge({ failed: "Error: Lost place" }, made, known).result, "not comparable");
    assert.deepEqual(judge({ failed: "Error: Lost place at f" }, made, crash), { result: "intended", text: "known" });
    assert.deepEqual(judge(made, { failed: "Error: x" }, known), { result: "differ", text: "Error: x" });
    assert.equal(judge({ unknown: true }, made, known).result, "no reference");
    assert.equal(judge({ unknown: true }, { failed: "Error" }, undefined).result, "differ");
    const other = { ...made, runs: [{ status: 0, output: "2\n", error: null }] };
    assert.match(judge(made, other, undefined).text, /^run 1: .*1\\n.* was, .*2\\n.* is$/);
    assert.deepEqual(judge(made, other, known), { result: "intended", text: "known" });
    assert.equal(judge(made, other, crash).result, "differ");
    assert.match(judge(made, made, known).text, /still listed/);
    const one = { outcome: { refused: [finding("BODY02", 1), finding("BODY02", 4)] } }, two = { outcome: { refused: [finding("BODY02", 1), finding("BODY02", 5)] } };
    assert.match(judge(one, two, undefined).text, /^finding 2: /);
    assert.deepEqual([judge(one, two, undefined, false).result, judge(made, two, undefined, false).result], ["agree", "differ"]);
    assert.match(judge(made, one, undefined).text, /^accepted was, refused with .*BODY02/);
    assert.equal(judge(one, { outcome: { refused: one.outcome.refused.map(row => ({ ...row, expected: "Int32" })) } }, undefined).result, "agree");
});

test("a changed limit, invalid field, output code or client outcome is a difference", () => {
    const reason = (left, right) => {
        const result = judge(left, right, undefined);
        assert.equal(result.result, "differ");
        return result.text;
    };
    const limited = dimension => ({ outcome: { limited: { dimension } } });
    const invalid = field => ({ outcome: { invalid: { code: "IN01", field } } });
    assert.match(reason(limited("bytes"), limited("nodes")), /^limit:/);
    assert.match(reason(invalid("module"), invalid("path")), /^issue:/);
    const refused = { outcome: made.outcome, refused: "A_LINK" };
    assert.match(reason(made, refused), /^output:/);
    assert.match(reason(refused, { ...refused, refused: "A_UNSUPPORTED" }), /^output:/);
    for (const change of [{ status: 1 }, { error: "failed" }]) {
        assert.match(reason(made, { ...made, runs: [{ ...made.runs[0], ...change }] }), /^run 1:/);
    }
});

test("an independent observation checks calls and every additional client even when both compilers agree", () => {
    const content = { source: "export function f(): int32 { return 1; }", library: true, accepted: true,
        calls: [{ call: "f", gives: 1 }] };
    const project = observed(content, { "another.mjs": "" });
    const first = { status: 0, output: '{"gives":1}\n' }, last = { status: 0, output: "" };
    const observe = runs => project.observe({ outcome: made.outcome, runs });
    assert.equal(observe([first, last]), null);
    assert.match(observe([first]), /did not run/);
    assert.match(observe([first, { ...last, status: 1 }]), /client 2 failed/);
    assert.match(observe([{ ...first, output: '{"gives":2}\n' }, last]), /call 1 f/);
});

test("the words of a command become a project, and a missing file is no project", () => {
    const words = ["--diagnostics", "3", "--out", "out", "--library", "a.ts", "--export", "f", "--export", "g", "b.ts"];
    const project = projectOfCommand(words, { "a.ts": "1", "b.ts": { base64: "/w==" } });
    assert.deepEqual([project.library, project.exports, project.roots, project.limits.diagnostics], [true, ["f", "g"], [["project", "a.ts"]], 3]);
    assert.deepEqual(project.modules.map(row => [row.module, [...row.bytes]]), [["a.ts", [49]], ["b.ts", [255]]]);
    assert.equal(projectOfCommand(words, { "a.ts": "1" }), null);
});

test("every case and the example program are projects, and names choose groups and files", async () => {
    const projects = new Map([...await cases(), ...samples()]), names = [...projects.keys()];
    assert.deepEqual(chosen(names, ["examples"]), ["examples/main"]);
    assert.ok(chosen(names, ["cases/numbers"]).length > 100);
    assert.throws(() => chosen(names, ["examples/mai"]), /No such project/);
    assert.equal(entryFor("cases/syntax/source-surfaces:unknown-escapes-have-exact-source-1")?.includes("escape"), true);
    assert.equal(entryFor("cases/constants/applications/deferred:in-an-arrow-that-another-function-calls")?.error, "Expired activation");
    for (const name of [...chosen(names, ["examples"]), "cases/failure/releases/order:owners-end-between-error-handler"]) {
        const { modules, roots, files, runs } = await projects.get(name)();
        assert.ok(modules.length > 0 && roots.length > 0, name);
        for (const { arguments: words } of runs) assert.ok(files[words[0]] !== undefined || words[0].startsWith("out/"), name);
    }
});

test("the text in front of a source moves the places of the applications, and none in a text of code", async () => {
    const projects = await variants(["variants", "budgets"]);
    for (const name of ["code/text-positions:two-wrappers-behind-astral-text", "code/findings:a-related-place-in-the-text"]) {
        const project = projects.get("variants/" + name)();
        assert.equal(project.limits.bytes, limits.bytes);
        assert.equal(project.observe({ outcome: current.check(project) }), null, name);
        const short = projects.get("budgets/" + name)();
        assert.equal(short.limits.bytes, project.modules[0].bytes.length - 1);
        assert.equal(short.observe({ outcome: current.check(short) }), null, name);
    }
});

// A shape with a mistake would measure the refusal.
test("every shape is a correct program, except the one with findings", () => {
    for (const name of shapeNames) {
        assert.ok(shapeSize(name) > 0);
        const result = host.checkSource(build(host, shape(name, 10)));
        assert.deepEqual([result.issue, result.limit], [null, null], name);
        assert.deepEqual(result.diagnostics.map(row => row.code), name === "findings" ? Array(10).fill("BODY02") : [], name);
    }
});

test("a module belongs to the file with all its functions, and a sample to the first stage on its stack", () => {
    const sources = [{ stage: "base", names: new Set(["same"]) }, { stage: "verify", names: new Set(["walk", "same"]) }, { stage: "names", names: new Set(["bind"]) }];
    const text = names => names.map(name => "function " + name + "() {}").join("\n");
    const stageOf = owners([{ path: "m0.mjs", text: text(["same", "$function1"]) }, { path: "m1.mjs", text: text(["walk", "same$2"]) }, { path: "m2.mjs", text: text(["$function2"]) },
        { path: "m3.mjs", text: text(["walk_1", "same_2"]) }], sources);
    assert.deepEqual([...stageOf], [["m0.mjs", "base"], ["m1.mjs", "verify"], ["m3.mjs", "verify"]]);
    const node = (id, functionName, url, children) => ({ id, callFrame: { functionName, url }, children });
    const nodes = [node(1, "(root)", "", [2, 4, 5]), node(2, "walk", "file:///x/m1.mjs", [3]), node(3, "same", "file:///x/m0.mjs"), node(4, "same", "file:///x/m0.mjs"), node(5, "(garbage collector)", "")];
    assert.deepEqual(divided({ nodes, samples: [2, 3, 4, 5], timeDeltas: [1000, 2000, 3000, 4000] }, stageOf), { verify: 3, other: 3, "garbage collection": 4 });
});

test("growth is judged on the last doubling, and only where it can be measured", () => {
    const row = verify => ({ outcome: { accepted: true }, stages: { names: 10, verify } });
    const text = growthTable([{ name: "square 5", results: [2, 8, 32, 128].map(row) }, { name: "small 5", results: [1, 1, 1, 4].map(row) }]);
    assert.match(text, /square 5 .* 1\.72 !\s+verify 2\.0 \(128\)/);
    assert.match(text, /small 5 .*-/);
    assert.match(counts([{ name: "a/b", result: "agree" }]), /a\s+1\s+0\s+0\s+0/);
});

test("an output runs with the files beside it, and the name of the first module is filled in", async () => {
    await mkdir(".temp", { recursive: true });
    const folder = await mkdtemp(resolve(".temp/output-"));
    await mkdir(join(folder, "out"));
    await writeFile(join(folder, "out/manifest.json"), JSON.stringify({ exports: [{ name: "f", module: "module7.mjs" }] }));
    await writeFile(join(folder, "out/module7.mjs"), "export const f = () => 42;\n");
    const files = { "a.mjs": 'import { f } from "./out/@entry"; console.log(f());', "b.mjs": 'throw new RangeError("no");' };
    const runs = await runAll(folder, { files, runs: [{ arguments: ["a.mjs"] }, { arguments: ["b.mjs"] }] });
    assert.deepEqual(runs, [{ status: 0, output: "42\n", error: null }, { status: 1, output: "", error: "RangeError: no" }]);
});

test("a project observes each result in call order, including tasks and failures", async () => {
    await mkdir(".temp", { recursive: true });
    const folder = await mkdtemp(resolve(".temp/client-"));
    await mkdir(join(folder, "out"));
    const entries = ["value", "task", "fail", "other", "nothing"].map(name => ({ name, module: "module0.mjs" }));
    await writeFile(join(folder, "out/module0.mjs"), `
        let state = 0;
        export function value(n) { return state + n; }
        export function task() {
            return { take(receive) { queueMicrotask(() => receive({ ok: true, value: ++state })); } };
        }
        export function fail() { throw new Error("ZeroDivisor"); }
        export function other() { throw new Error("constructor"); }
        export function nothing() {}
    `);
    const calls = [{ call: "task", gives: 1 }, { call: "value", with: [41] }, { call: "fail" }, { call: "other" }, { call: "nothing" }];
    const project = caseProject({ library: true, source: "", calls });
    for (const kind of ["current", "released"]) {
        const manifest = kind === "current" ? { exports: entries } : { entries };
        await writeFile(join(folder, "out/manifest.json"), JSON.stringify(manifest));
        const [run] = await runAll(folder, project, kind);
        assert.equal(run.status, 0, run.error);
        const message = kind === "current" ? "ZeroDivisor" : "Division by zero";
        assert.deepEqual(run.output.trimEnd().split("\n").map(line => JSON.parse(line)), [
            { gives: 1 }, { gives: 42 }, { throws: message }, { throws: "constructor" }, {},
        ]);
    }
    const other = caseProject({ library: true, source: "", calls: [{ call: "task", gives: 2 }, ...calls.slice(1)] });
    assert.deepEqual(project.files, other.files);
});

test("a number always selects the same program with closures", () => {
    const texts = Array.from({ length: 200 }, (_, seed) => closureText(seed + 1));
    assert.deepEqual(texts, texts.map((_, seed) => closureText(seed + 1)));
    for (const part of ["move((): void", "twice(", "with2(", "for (let", "s += eat(move("]) assert.ok(texts.filter(text => text.split("\n").at(-2).includes(part)).length > 20, part);
});

test("a recorded worker keeps each provider's source, calling convention and evidence", () => {
    const input = { source: "main.ts", start: 4, revision: "r1", specifier: "./one", symbol: "f", evidence: { inert: true } };
    const other = { ...input, start: 32, specifier: "./two", symbol: "g" };
    const bindings = [{ ...input, convention: "Locations" }, { ...other, convention: "Values" }];
    const files = { "main.ts": "", "links.json": JSON.stringify({ bindings }) };
    const recorded = projectOfCommand(["--worker", "--providers", "links.json", "main.ts"], files);
    assert.equal(recorded.worker, true);
    assert.deepEqual(recorded.providers, [{ ...input, locations: true }, { ...other, locations: false }]);
    const ordinary = projectOfCommand(["main.ts"], files);
    assert.equal(ordinary.worker, false);
    assert.deepEqual(ordinary.providers, []);
});
