import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { SourceMap } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { compileClient } from "@tsonic/host/build";
import { target } from "../../../build/target.mjs";
import { random } from "../generate.mjs";
import { printed } from "../lower.mjs";
import { started } from "../../support/boundary.mjs";
import { moduleOf } from "../../support/foreign.mjs";
import { decoded, placeAt, sourceOf, unicodeError, unicodeSource } from "../../support/mappings.mjs";
import { compile, run, sandbox, write } from "../../support/project.mjs";

// Trees in which each call has a name with a number, and the mark with this number. `held` is a binding around everything.
function calls(seed) {
    const r = random(seed),
        held = { wanted: "held" },
        marks = [];
    let classes = [];
    const mark = () => {
        marks.push([r.below(3000), r.below(200)]);
        return marks.length - 1;
    };
    const plain = depth =>
        r.pick([{ kind: "text", value: r.pick(["", "𝒳 λ", "\n"]) }, { kind: "reference", binding: held }, call(depth)]);
    const list = depth => Array.from({ length: r.below(3) }, () => plain(depth));
    // Each number is given in the order of the rows, so the mark is made after the parts.
    function call(depth) {
        if (depth > 5) {
            return { kind: "reference", binding: held };
        }
        const object = plain(depth + 1),
            inputs = list(depth + 1),
            number = mark();
        if (r.chance(10)) {
            classes.push({ wanted: "new" + number });
            return { kind: "create", binding: classes.at(-1), inputs, mark: marks[number] };
        }
        const callee = r.chance(10)
            ? { kind: "arrow", parameters: [], body: r.chance(50) ? block(depth + 1) : [raise(depth + 1)] }
            : { kind: "member", object, name: "call" + number };
        return { kind: "invoke", callee, inputs, mark: marks[number] };
    }
    function raise(depth) {
        const value = call(depth),
            number = mark();
        return {
            kind: "raise",
            value: { kind: "sequence", items: [{ kind: "text", value: "raise" + number }, value] },
            mark: marks[number],
        };
    }
    const block = depth =>
        Array.from({ length: 1 + r.below(3) }, () =>
            r.chance(30) && depth < 5
                ? {
                      kind: "if",
                      test: call(depth),
                      yes: block(depth + 1),
                      no: r.chance(50) ? block(depth + 1) : null,
                      mark: marks[mark()],
                  }
                : { kind: "evaluate", value: call(depth), mark: marks[mark()] },
        ).concat(r.chance(30) ? [raise(depth)] : []);
    const items = Array.from({ length: 1 + r.below(3) }, (_, at) => {
        classes = [];
        const body = [...block(0), { kind: "evaluate", value: { kind: "text", value: "none" } }];
        return { kind: "function", star: false, binding: { wanted: "run" + at }, parameters: [held, ...classes], body };
    });
    return { items, marks };
}

let printer;
function client() {
    return (printer ??= compileClient("test/output/client.ts", { contracts: target.contracts }));
}

test("each call and each throw has its place, for a reader of the standard and for Node", async () => {
    // 0.2.0 compiles the client, and runs only on its own Node. The other tests of this file run on each one.
    const api = await client();
    let found = 0;
    for (let seed = 1; seed <= 400; seed += 1) {
        const { items, marks } = calls(seed),
            { text, mappings } = printed(api, items),
            rows = decoded(mappings);
        const map = new SourceMap({ version: 3, sources: ["main.ts"], names: [], mappings });
        const check = (offset, mark, what) => {
            const [line, column] = placeAt(text, offset),
                { originalLine, originalColumn } = map.findEntry(line, column);
            assert.deepEqual(sourceOf(rows, line, column), mark, what + " of seed " + seed);
            assert.deepEqual([originalLine, originalColumn], mark, what + " of seed " + seed);
            found += 1;
        };
        for (const one of text.matchAll(/\.call(\d+)\(/g)) {
            check(one.index + 1, marks[one[1]], one[0]);
        }
        for (const one of text.matchAll(/new new(\d+)\(/g)) {
            check(one.index, marks[one[1]], one[0]);
        }
        for (const one of text.matchAll(/throw "raise(\d+)"/g)) {
            check(one.index, marks[one[1]], one[0]);
        }
        for (const one of text.matchAll(/^function |"none"/gm)) {
            assert.equal(sourceOf(rows, ...placeAt(text, one.index)), null);
            assert.equal(map.findEntry(...placeAt(text, one.index)).originalSource, undefined);
        }
    }
    assert.ok(found > 5000);
});

test("foreign paths use only reported marks and put home first even after a foreign call", async () => {
    const api = await client();
    for (const withHome of [false, true]) {
        const binding = { wanted: "check" };
        const call = path => ({
            kind: "invoke",
            callee: { kind: "reference", binding },
            inputs: [],
            mark: [1, 7, path],
        });
        const paths = ["a.ts", "b.ts", "a.ts", ...(withHome ? ["main.ts", "b.ts"] : [])];
        const body = paths.map(path => ({ kind: "evaluate", value: call(path) }));
        body.push({ kind: "return", value: { kind: "text", value: "end", mark: [0, 0, "unused.ts"] } });
        const { sources, text, mappings } = printed(api, [
            { kind: "function", binding, star: false, parameters: [], body },
        ]);
        assert.deepEqual(sources, withHome ? ["main.ts", "a.ts", "b.ts"] : ["a.ts", "b.ts"]);
        const rows = decoded(mappings);
        const map = new SourceMap({ version: 3, sources, names: [], mappings });
        const calls = [...text.matchAll(/^ +check\(/gm)];
        assert.equal(calls.length, paths.length);
        for (const [i, item] of calls.entries()) {
            const [line, column] = placeAt(text, item.index + item[0].indexOf("check"));
            const segment = rows[line].findLast(part => part.column <= column);
            assert.deepEqual([sources[segment.index], segment.source], [paths[i], [1, 7]]);
            assert.equal(map.findEntry(line, column).originalSource, paths[i]);
        }
    }
});

test("repeated statements preserve marked calls and end each mapped range", async () => {
    const api = await client(),
        binding = { wanted: "check" };
    const call = mark => ({
        kind: "evaluate",
        value: { kind: "invoke", callee: { kind: "reference", binding }, inputs: [], mark },
    });
    const blank = { kind: "evaluate", value: { kind: "text", value: "blank" } };
    const repeated = [call([3, 7]), blank, blank];
    const body = Array.from({ length: 6 }, () => [call([2, 1]), ...repeated]).flat();
    const { text, mappings } = printed(api, [{ kind: "function", binding, star: false, parameters: [], body }]);
    const rows = decoded(mappings);
    const map = new SourceMap({ version: 3, sources: ["main.ts"], names: [], mappings });
    const calls = [...text.matchAll(/^ +check\(/gm)];
    assert.equal(calls.length, 12);
    for (const [index, match] of calls.entries()) {
        const [line, column] = placeAt(text, match.index + match[0].indexOf("check"));
        const mark = index % 2 ? [3, 7] : [2, 1];
        const { originalLine, originalColumn } = map.findEntry(line, column);
        assert.deepEqual(sourceOf(rows, line, column), mark);
        assert.deepEqual([originalLine, originalColumn], mark);
        if (index % 2) {
            assert.equal(rows[line + 1][0].source, null);
            assert.equal(map.findEntry(line + 1, column).originalSource, undefined);
        }
    }
});

// `program` ends with an error. The answer has the lines "function file:line" of its stack.
function stackOf(files, { program = "out/start.mjs", words = [], ...options } = {}) {
    const at = compile(files, { settings: { autoImport: ["lang:all"] }, ...options }).cwd,
        { stderr } = run(at, [...words, program], { status: 1 });
    return { at, stderr, stack: frames(stderr) };
}
const frames = text =>
    [
        ...text.matchAll(/^    at (?:(?:async |new )?(\S+) .*?)?\(?(?:file:\/\/)?[^()\s]*?([^/()\s]+):(\d+):\d+\)?$/gm),
    ].map(([, name, file, line]) => (name ?? "") + " " + file + ":" + line);

test("an error of a check has the lines of the source, through functions and a closure", () => {
    const { stack, stderr } = stackOf({
        "main.ts": `function divide(a: int32, b: int32): int32 {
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
`,
    });
    assert.match(stderr, /Division by zero/);
    assert.deepEqual(
        stack.filter(row => row.includes("main.ts")).map(row => row.split(":")[1]),
        ["2", "14", "7", "13"],
        stderr,
    );
});

test("an error of a native file and a throw have the lines of the source", () => {
    const declared = moduleOf("events", [{ declaration: "fail(): void", rules: { fails: true } }], "", "./fault.js");
    const files = {
        ...declared,
        "main.ts": `import { fail } from "./events.js";
function first(): void { const 𝒳𝒳 = "𝒳𝒳𝒳"; fail(); }

export function main(): void {
    try {
        first();
    } catch (error) {
        throw new Error("again");
    }
}
`,
    };
    const cwd = sandbox({ ...files, "fault.js": 'export function fail() { throw new Error("own"); }\n' });
    const { stack, stderr } = stackOf(files, { cwd });
    assert.match(stderr, /again/);
    assert.ok(stack[0].endsWith("main.ts:8"), stderr);
    writeFileSync(join(cwd, "main.ts"), files["main.ts"].replace('throw new Error("again")', "throw move(error)"));
    const again = stackOf({}, { cwd });
    // The receipt captures the message. The original stack belongs to its cause.
    const cause = again.stderr.split("[cause]: Error: own")[1];
    assert.ok(cause, again.stderr);
    const original = frames(cause.replace(/^  /gm, ""));
    assert.ok(original[0].endsWith("fault.js:1"), again.stderr);
    for (const trace of [original, again.stack]) {
        assert.deepEqual(
            trace.filter(row => row.includes("main.ts:")),
            ["first main.ts:2", "main main.ts:6"],
            again.stderr,
        );
    }
});

test("an error in a text of `code` has the line of the `code`", () => {
    const cwd = sandbox(
        {
            "main.ts": `import { FunctionAst, TypeAst, TypeReference } from "common:ast";

export function main(): void {
    const divide =
        code<(a: int32, b: int32) => int32>({ text: "(a, b) => a / b", types: [] });
    divide(1, 0);
}
`,
        },
        { "@tsonic/common": "*" },
    );
    const { stack, stderr } = stackOf({}, { cwd });
    assert.deepEqual(
        stack.filter(row => row.includes("main.ts")).map(row => row.split(":")[1]),
        ["5", "6"],
        stderr,
    );
});

test("a task shows the line at which it goes on", () => {
    const { stderr } = stackOf({
        "main.ts": `async function step(n: int32): Task<int32> { return n; }

export async function main(): Task<void> {
    await step(1);
    throw new Error("own");
}
`,
    });
    assert.match(stderr, /main\.ts:5/);
});

test("a release that several exits share has no line of the source", () => {
    const boundary = moduleOf(
        "boundary",
        [{ declaration: "started(items: owned<Sequence<int32>>): Sequence<int32>", rules: { thread: "program" } }],
        "",
        "./steps.js",
    );
    const { stack, stderr } = stackOf({
        ...boundary,
        "steps.js": "export " + started,
        "main.ts": `import { started } from "./boundary";
function* fail(): Sequence<int32> { try { yield 1; } finally { throw new Error("own"); } }
function last(n: int32): void {
    const held = started(fail());
    if (n === 1) return;
    if (n === 2) return;
}
export function main(): void {
    last(2);
}
`,
    });
    const own = stack.filter(row => /main\.ts|module0/.test(row));
    assert.match(own[0], /main\.ts:2$/, stderr);
    assert.match(own[1], /last module0\.mjs:/, stderr);
    assert.match(own[2], /main main\.ts:9$/, stderr);
});

test("a map names its source from its own folder, and nothing else names the map", () => {
    const empty = compile({ "main.ts": "export function main(): void {}" });
    const blank = JSON.parse(readFileSync(join(empty.cwd, "out/module0.mjs.map"), "utf8"));
    assert.deepEqual(blank.sources, []);
    assert.equal(blank.mappings, "");
    const { cwd } = compile({ "main.ts": 'export function main(): void { throw new Error("test"); }' }),
        read = file => readFileSync(join(cwd, "out", file), "utf8");
    const map = JSON.parse(read("module0.mjs.map"));
    assert.deepEqual(Object.keys(map), ["version", "sources", "names", "mappings"]);
    assert.deepEqual([map.version, map.sources, map.names], [3, ["../main.ts"], []]);
    assert.ok(read("module0.mjs").endsWith("\n//# sourceMappingURL=module0.mjs.map\n"));
    assert.doesNotMatch(read("manifest.json") + read("start.mjs"), /\.map/);
});

test("the modules of an installed library have lines in its folder, and a library shows them with a flag of Node", () => {
    const cwd = sandbox(),
        library = join(cwd, "node_modules/count parts");
    mkdirSync(library, { recursive: true });
    write(library, "package.json", JSON.stringify({ name: "count parts", version: "1.0.0", type: "module" }));
    write(library, "tsonic.json", JSON.stringify({ name: "count", targets: ["js"], source: "." }));
    write(library, "index.ts", "export function part(n: int32): int32 {\n    return 1 / n;\n}\n");
    writeFileSync(
        join(cwd, "package.json"),
        JSON.stringify({ type: "module", dependencies: { "count parts": "1.0.0" } }),
    );
    const source =
        'import { part } from "count";\nexport function run(): int32 {\n    return part(0);\n}\nexport function main(): void {\n    run();\n}\n';
    write(cwd, "main.ts", source);
    const lines = ["index.ts:2", "main.ts:3"];
    const program = stackOf({}, { cwd });
    assert.deepEqual(
        program.stack.map(row => row.split(" ")[1]).filter(row => row.includes(".ts")),
        [...lines, "main.ts:6"],
        program.stderr,
    );
    write(cwd, "caller.mjs", 'const { run } = await import("./out/" + process.argv[2]);\nrun();\n');
    const { manifest } = compile({}, { cwd, names: ["run"] });
    const { stderr } = run(cwd, ["--enable-source-maps", "caller.mjs", manifest.exports[0].module], { status: 1 });
    assert.deepEqual(
        frames(stderr)
            .map(row => row.split(" ")[1])
            .filter(row => row.includes(".ts")),
        lines,
        stderr,
    );
});

test("UTF-8 and UTF-16 hosts print the same identifiers, escapes, columns and diagnostics", async () => {
    const cases = new URL("../test/cases/", import.meta.resolve("@tsonic/host/build"));
    const { inBytes } = await import(new URL("bytes.mjs", cases));
    const { build } = await import(new URL("current.mjs", cases));
    const { projectOf } = await import(new URL("read.mjs", cases));
    const node = await import("@tsonic/javascript");
    const { api: bytes } = await inBytes(import.meta.resolve("@tsonic/javascript"));
    const source = unicodeSource;
    const { withCaseDriver, frameSource } = await import(new URL("../program/entry/executor.mjs", cases));
    const check = (api, text) => api.checkSource(build(withCaseDriver(api, frameSource), projectOf({ source: text })));
    function files(api) {
        const { assembly: program, diagnostics } = check(api, source);
        assert.ok(program, JSON.stringify(diagnostics));
        const { request, issue } = api.prepareJavaScript(program, api.createChoices());
        assert.equal(issue, null);
        const output = api.emitJavaScript(request, api.createOptions(false));
        assert.ok(output.project, JSON.stringify(output.diagnostic));
        return structuredClone(output.project.files);
    }
    const expected = files(node);
    assert.deepEqual(files(bytes), expected);
    const { text, mappings } = expected.find(file => file.sources !== null);
    assert.ok(text.includes('"é漢😀\\u2028a\\u2029b\\n\\x01c"'), text);
    const at = text.indexOf("π漢𝒳()", text.indexOf("é漢😀"));
    assert.ok(at > text.indexOf("é漢😀"), text);
    assert.deepEqual(sourceOf(decoded(mappings), ...placeAt(text, at)), placeAt(source, source.lastIndexOf("π漢𝒳()")));
    const bad = unicodeError;
    const errors = structuredClone(check(node, bad).diagnostics);
    assert.equal(errors[0].site.start, bad.indexOf("missing"));
    assert.deepEqual(structuredClone(check(bytes, bad).diagnostics), errors);
});

test("nested calls retain their own columns across a saved input, an indirect call and an else if", async () => {
    const api = await client();
    const [f, g, h, x, saved] = ["f", "g", "h", "x", "saved"].map(wanted => ({ wanted }));
    const ref = binding => ({ kind: "reference", binding });
    const invoke = (callee, column, ...inputs) => ({ kind: "invoke", callee, inputs, mark: [7, column] });
    for (const keep of [false, true]) {
        const first = invoke(ref(g), 14, ref(x)),
            last = invoke(ref(h), 20);
        const body = [
            {
                kind: "if",
                test: ref(x),
                yes: [],
                mark: [1, 0],
                no: [{ kind: "if", test: ref(x), yes: [], no: null, mark: [2, 6] }],
            },
            { kind: "evaluate", value: invoke({ kind: "element", object: ref(f), index: ref(x) }, 32, ref(x)) },
            { kind: "evaluate", value: invoke({ kind: "arrow", parameters: [], body: [] }, 41) },
        ];
        if (keep) {
            body.push({ kind: "constant", binding: saved, value: first });
        }
        body.push({ kind: "return", value: invoke(ref(f), 12, keep ? ref(saved) : first, last), mark: [7, 5] });
        const { text, mappings, sources } = printed(api, [
            { kind: "function", binding: { wanted: "run" }, star: false, parameters: [f, g, h, x], body },
        ]);
        const rows = decoded(mappings),
            map = new SourceMap({ version: 3, names: [], mappings, sources });
        const at = (term, expected, skip = 0) => {
            const start = text.indexOf(term);
            assert.notEqual(start, -1, text);
            const [line, column] = placeAt(text, start + skip);
            assert.deepEqual(sourceOf(rows, line, column), expected, text);
            const entry = map.findEntry(line, column);
            assert.deepEqual([entry.originalLine, entry.originalColumn], expected, text);
        };
        at("else if", [2, 6], 5);
        at("f[x](", [7, 32], 4);
        at(")()", [7, 41], 1);
        at("return ", [7, 5]);
        at("return f(", [7, 12], 7);
        at("g(x)", [7, 14]);
        at("h()", [7, 20]);
    }
});

test("a native loop reports its item request on the source header", () => {
    const source = `export function main(): void {
    for (const c of "ab") {
        if (c === char("b")) throw new Error("end");
    }
}`;
    const { cwd, manifest } = compile({ "main.ts": source });
    const module = manifest.exports.find(entry => entry.name === "main").module;
    const output = join(cwd, "out", module);
    const text = readFileSync(output, "utf8");
    const map = JSON.parse(readFileSync(output + ".map", "utf8"));
    const header = text.indexOf("while (");
    assert.notEqual(header, -1, text);
    const spot = placeAt(text, header);
    const expected = placeAt(source, source.indexOf("for ("));
    assert.deepEqual(sourceOf(decoded(map.mappings), ...spot), expected);
    const { originalLine, originalColumn } = new SourceMap(map).findEntry(...spot);
    assert.deepEqual([originalLine, originalColumn], expected);
});
