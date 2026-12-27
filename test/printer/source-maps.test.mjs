import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { SourceMap } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../scripts/target.mjs";
import { random } from "../output/generate.mjs";
import { printed } from "../output/lower.mjs";
import { started } from "../support/boundary.mjs";
import { moduleOf } from "../support/foreign.mjs";
import { decoded, placeAt, sourceOf, unicodeError, unicodeSource } from "../support/mappings.mjs";
import { compile, run, sandbox, write } from "../support/project.mjs";

// Trees in which each call has a name with a number, and the mark with this number. `held` is a binding around everything.
function calls(seed) {
    const r = random(seed), held = { wanted: "held" }, marks = [];
    let classes = [];
    const mark = () => {
        marks.push([r.below(3000), r.below(200)]);
        return marks.length - 1;
    };
    const plain = depth => r.pick([{ kind: "text", value: r.pick(["", "𝒳 λ", "\n"]) }, { kind: "reference", binding: held }, call(depth)]);
    const list = depth => Array.from({ length: r.below(3) }, () => plain(depth));
    // Each number is given in the order of the rows, so the mark is made after the parts.
    function call(depth) {
        if (depth > 5) return { kind: "reference", binding: held };
        const object = plain(depth + 1), inputs = list(depth + 1), number = mark();
        if (r.chance(10)) {
            classes.push({ wanted: "new" + number });
            return { kind: "create", binding: classes.at(-1), inputs, mark: marks[number] };
        }
        const callee = r.chance(10) ? { kind: "arrow", parameters: [], body: r.chance(50) ? block(depth + 1) : [raise(depth + 1)] } : { kind: "member", object, name: "call" + number };
        return { kind: "invoke", callee, inputs, mark: marks[number] };
    }
    function raise(depth) {
        const value = call(depth), number = mark();
        return { kind: "raise", value: { kind: "sequence", items: [{ kind: "text", value: "raise" + number }, value] }, mark: marks[number] };
    }
    const block = depth => Array.from({ length: 1 + r.below(3) }, () => r.chance(30) && depth < 5
        ? { kind: "if", test: call(depth), yes: block(depth + 1), no: r.chance(50) ? block(depth + 1) : null, mark: marks[mark()] }
        : { kind: "evaluate", value: call(depth), mark: marks[mark()] }).concat(r.chance(30) ? [raise(depth)] : []);
    const items = Array.from({ length: 1 + r.below(3) }, (_, at) => {
        classes = [];
        const body = [...block(0), { kind: "evaluate", value: { kind: "text", value: "none" } }];
        return { kind: "function", star: false, binding: { wanted: "run" + at }, parameters: [held, ...classes], body };
    });
    return { items, marks };
}

test("each call and each throw has its place, for a reader of the standard and for Node", async () => {
    // 0.2.0 compiles the client, and runs only on its own Node. The other tests of this file run on each one.
    const api = await compileClient("test/output/client.ts", { contracts: target.contracts });
    let found = 0;
    for (let seed = 1; seed <= 400; seed += 1) {
        const { items, marks } = calls(seed), { text, mappings } = printed(api, items), rows = decoded(mappings);
        const map = new SourceMap({ version: 3, sources: ["main.ts"], names: [], mappings });
        const check = (offset, mark, what) => {
            const [line, column] = placeAt(text, offset), { originalLine, originalColumn } = map.findEntry(line, column);
            assert.deepEqual(sourceOf(rows, line, column), mark, what + " of seed " + seed);
            assert.deepEqual([originalLine, originalColumn], mark, what + " of seed " + seed);
            found += 1;
        };
        for (const one of text.matchAll(/\.call(\d+)\(/g)) check(one.index + 1, marks[one[1]], one[0]);
        for (const one of text.matchAll(/new new(\d+)\(/g)) check(one.index, marks[one[1]], one[0]);
        for (const one of text.matchAll(/throw "raise(\d+)"/g)) check(one.index, marks[one[1]], one[0]);
        for (const one of text.matchAll(/^function |"none"/gm)) {
            assert.equal(sourceOf(rows, ...placeAt(text, one.index)), null);
            assert.equal(map.findEntry(...placeAt(text, one.index)).originalSource, undefined);
        }
    }
    assert.ok(found > 5000);
});

// `program` ends with an error. The answer has the lines "function file:line" of its stack.
function stackOf(files, { program = "out/start.mjs", words = [], ...options } = {}) {
    const at = compile(files, options).cwd, { stderr } = run(at, [...words, program], { status: 1 });
    return { at, stderr, stack: frames(stderr) };
}
const frames = text => [...text.matchAll(/^    at (?:(?:async |new )?(\S+) .*?)?\(?(?:file:\/\/)?[^()\s]*?([^/()\s]+):(\d+):\d+\)?$/gm)].map(([, name, file, line]) => (name ?? "") + " " + file + ":" + line);

test("an error of a check has the lines of the source, through functions and a closure", () => {
    const { stack, stderr } = stackOf({ "main.ts": `function divide(a: int32, b: int32): int32 {
    return a / b;
}
function each(values: int32[], action: (value: int32) => int32): int32 {
    let sum = 0;
    for (const value of values)
        sum += action(value);
    return sum;
}
export function main(): void {
    const by = 0;
    const list: int32[] = [1, 2];
    each(list,
        value => divide(value, by));
}
` });
    assert.match(stderr, /Division by zero/);
    assert.deepEqual(stack.filter(row => row.includes("main.ts")).map(row => row.split(":")[1]), ["2", "14", "7", "13"], stderr);
});

test("an error of a native file and a throw have the lines of the source", () => {
    const declared = moduleOf("events", [{ declaration: "fail(): void", rules: { fails: true, inputs: [] } }]);
    const files = { ...declared, "main.ts": `import { fail } from "./events.js";
function first(): void { const 𝒳𝒳 = "𝒳𝒳𝒳"; fail(); }

export function main(): void {
    try {
        first();
    } catch (error) {
        throw new Error("again");
    }
}
` };
    const cwd = sandbox({ ...files, "events.mjs": 'export function fail() { throw new Error("own"); }\n' });
    const { stack, stderr } = stackOf(files, { cwd });
    assert.match(stderr, /again/);
    assert.ok(stack[0].endsWith("main.ts:8"), stderr);
    writeFileSync(join(cwd, "main.ts"), files["main.ts"].replace('throw new Error("again")', "throw move(error)"));
    const again = stackOf({}, { cwd });
    // The receipt captures the message. The original stack belongs to its cause.
    const cause = again.stderr.split("[cause]: Error: own")[1];
    assert.ok(cause, again.stderr);
    const original = frames(cause.replace(/^  /gm, ""));
    assert.ok(original[0].endsWith("events.mjs:1"), again.stderr);
    for (const trace of [original, again.stack]) {
        assert.deepEqual(trace.filter(row => row.includes("main.ts:")), ["first main.ts:2", "main main.ts:6"], again.stderr);
    }
});

test("an error in a text of `code` has the line of the `code`", () => {
    const { stack, stderr } = stackOf({ "main.ts": `// A function from a text.

export function main(): void {
    const divide =
        code<(a: int32, b: int32) => int32>({ text: "(a, b) => a / b", types: [] });
    divide(1, 0);
}
` });
    assert.deepEqual(stack.filter(row => row.includes("main.ts")).map(row => row.split(":")[1]), ["5", "6"], stderr);
});

test("a task shows the line at which it goes on", () => {
    const { stderr } = stackOf({ "main.ts": `async function step(n: int32): Task<int32> { return n; }

export async function main(): Task<void> {
    await step(1);
    throw new Error("own");
}
` });
    assert.match(stderr, /main\.ts:5/);
});

test("a release that several exits share has no line of the source", () => {
    const boundary = moduleOf("boundary", [{ declaration: "started(items: owned<Sequence<int32>>): Sequence<int32>", rules: { thread: "program" } }]);
    const { stack, stderr } = stackOf({ ...boundary, "boundary.mjs": "export " + started, "main.ts": `import { started } from "./boundary";
function* fail(): Sequence<int32> { try { yield 1; } finally { throw new Error("own"); } }
function last(n: int32): void {
    const held = started(fail());
    if (n === 1) return;
    if (n === 2) return;
}
export function main(): void {
    last(2);
}
` });
    const own = stack.filter(row => /main\.ts|module0/.test(row));
    assert.match(own[0], /main\.ts:2$/, stderr);
    assert.match(own[1], /last module0\.mjs:/, stderr);
    assert.match(own[2], /main main\.ts:9$/, stderr);
});

test("a map names its source from its own folder, and nothing else names the map", () => {
    const { cwd } = compile({ "main.ts": "export function main(): void {}" }), read = file => readFileSync(join(cwd, "out", file), "utf8");
    const map = JSON.parse(read("module0.mjs.map"));
    assert.deepEqual(Object.keys(map), ["version", "sources", "names", "mappings"]);
    assert.deepEqual([map.version, map.sources, map.names], [3, ["../main.ts"], []]);
    assert.ok(read("module0.mjs").endsWith("\n//# sourceMappingURL=module0.mjs.map\n"));
    assert.doesNotMatch(read("manifest.json") + read("start.mjs"), /\.map/);
});

test("the modules of an installed library have lines in its folder, and a library shows them with a flag of Node", () => {
    const cwd = sandbox(), library = join(cwd, "node_modules/count parts");
    mkdirSync(library, { recursive: true });
    write(library, "package.json", JSON.stringify({ name: "count parts", version: "1.0.0", type: "module" }));
    write(library, "tsonic.json", JSON.stringify({ name: "count", targets: ["js"], source: "." }));
    write(library, "index.ts", "export function part(n: int32): int32 {\n    return 1 / n;\n}\n");
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ type: "module", dependencies: { "count parts": "1.0.0" } }));
    const source = 'import { part } from "count";\nexport function run(): int32 {\n    return part(0);\n}\nexport function main(): void {\n    run();\n}\n';
    write(cwd, "main.ts", source);
    const lines = ["index.ts:2", "main.ts:3"];
    const program = stackOf({}, { cwd });
    assert.deepEqual(program.stack.map(row => row.split(" ")[1]).filter(row => row.includes(".ts")), [...lines, "main.ts:6"], program.stderr);
    write(cwd, "caller.mjs", 'const { run } = await import("./out/" + process.argv[2]);\nrun();\n');
    const { manifest } = compile({}, { cwd, names: ["run"] });
    const { stderr } = run(cwd, ["--enable-source-maps", "caller.mjs", manifest.exports[0].module], { status: 1 });
    assert.deepEqual(frames(stderr).map(row => row.split(" ")[1]).filter(row => row.includes(".ts")), lines, stderr);
});

test("UTF-8 and UTF-16 hosts print the same identifiers, escapes, columns and diagnostics", async () => {
    const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
    const { inBytes } = await import(new URL("bytes.mjs", cases));
    const { build } = await import(new URL("current.mjs", cases));
    const { projectOf } = await import(new URL("read.mjs", cases));
    const node = await import("@tsonic/javascript");
    const { api: bytes } = await inBytes(import.meta.resolve("@tsonic/javascript"));
    const source = unicodeSource;
    const check = (api, text) => api.checkSource(build(api, projectOf({ source: text })));
    function files(api) {
        const { program, diagnostics } = check(api, source);
        assert.ok(program, JSON.stringify(diagnostics));
        const { request, issue } = api.prepareJavaScript(program, api.createChoices());
        assert.equal(issue, null);
        const output = api.emitJavaScript(request, api.createOptions(false));
        assert.ok(output.project, JSON.stringify(output.diagnostic));
        return structuredClone(output.project.files);
    }
    const expected = files(node);
    assert.deepEqual(files(bytes), expected);
    const { text, mappings } = expected.find(file => file.source !== null);
    assert.ok(text.includes('"é漢😀\\u2028a\\u2029b\\n\\x01c"'), text);
    const at = text.indexOf("π漢𝒳()", text.indexOf("é漢😀"));
    assert.ok(at > text.indexOf("é漢😀"), text);
    assert.deepEqual(sourceOf(decoded(mappings), ...placeAt(text, at)), placeAt(source, source.lastIndexOf("π漢𝒳()")));
    const bad = unicodeError;
    const errors = structuredClone(check(node, bad).diagnostics);
    assert.equal(errors[0].site.start, bad.indexOf("missing"));
    assert.deepEqual(structuredClone(check(bytes, bad).diagnostics), errors);
});
