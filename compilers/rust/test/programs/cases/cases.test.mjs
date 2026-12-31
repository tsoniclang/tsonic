import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/rust";
import { runClient } from "../../support/build.mjs";
import { caseApi, engine, selected, shared, sourceProject } from "../../support/adapter.mjs";
import { interpreterCases } from "../../support/miri.mjs";
import { groups, runAll, runRows } from "../../support/join.mjs";

const { requests } = await shared("comparison/judge.mjs");
const { calledCases, everyOutput, part, runCalls } = await shared("runner.mjs");

// Only observed temporary refusals belong here. Unrun cases remain required.
const pending = [];

test("shared calls agree with the case results and pending inventory", async context => {
    const called = await calledCases();
    const cases = part([...interpreterCases(called, context), ...returnedLoans()]);
    const failures = [];
    const every = rows => runAll(rows, undefined, failures);
    const { ran, wrong } = await runCalls(engine(), cases, { runAll: every, pending });
    wrong.push(...failures);
    context.diagnostic(ran + " cases ran");
    assert.ok(ran > 0);
    assert.equal(wrong.length, 0, wrong.join("\n"));
    assert.equal(ran + pending.length, cases.length);
    const { checkForms } = await shared("evidence/check.mjs");
    context.diagnostic(checkForms(called));
});

// Each call must restore the live allocation count, including when the
// second field fails after the first acquired heap-backed text.
test("native storage survives and releases partial objects", async () => {
    const { found } = await shared("comparison/judge.mjs");
    const compiler = engine();
    const rows = [];
    const read = expression => [
        "export function read(divisor: int32): int32 {",
        "    try {",
        "        const pair = " + expression + ";",
        "        return pair.value;",
        "    } catch (e) { return -1; }",
        "}",
    ];
    const pair = (extra = "", method = "") => [
        "class Pair {",
        "    name: string;",
        "    value: int32;",
        "    constructor(name: string, divisor: int32) {",
        "        this.name = name;",
        "        this.value = 10 / divisor;",
        extra,
        "    }",
        method,
        "}",
        ...read("new Pair(`ten${divisor}`, divisor)"),
    ];
    for (const [name, source] of [
        ["ordinary", pair()],
        ["addressed", pair("this.read();", "read(): int32 { return this.value; }")],
        ["hook", ['import { drop } from "lang:classes";', ...pair("", "@drop end(this: mut<Pair>): void {}")]],
        ["record", read("{ name: `ten${divisor}`, value: 10 / divisor }")],
    ]) {
        const calls = [
            { call: "read", with: [0], gives: -1 },
            { call: "read", with: [2], gives: 5 },
        ];
        const content = { library: true, accepted: ["read"], source, calls };
        const { project, program, differences } = found(compiler, content);
        assert.deepEqual(differences, [], name);
        const inputs = requests(calls);
        const output = await compiler.emit(project, inputs, program);
        assert.equal(output.failed, undefined, name);
        rows.push({ name, output, calls: inputs });
    }
    const answers = runAll(rows);
    for (const result of answers) {
        assert.deepEqual(result, [{ gives: -1 }, { gives: 5 }]);
    }
});

test("rejected Rust crates keep their names and later cases still run", () => {
    const rows = Array.from({ length: 34 }, (_, i) => ({ name: "row-" + i }));
    const seen = [];
    assert.throws(
        () =>
            groups(rows, batch => {
                seen.push(batch.map(row => row.name));
                if (seen.length === 1) {
                    return {
                        rejected: new Map([
                            [0, "first"],
                            [31, "last"],
                        ]),
                    };
                }
                if (seen.length === 2) {
                    return { rejected: new Map([[1, "second"]]) };
                }
                return { answers: batch.map(() => []) };
            }),
        /row-0 first[\s\S]*row-31 last[\s\S]*row-2 second/,
    );
    assert.deepEqual(
        seen.map(row => row.length),
        [32, 30, 29, 2],
    );
    assert.deepEqual(seen.at(-1), ["row-32", "row-33"]);
    assert.throws(
        () =>
            groups(rows, () => {
                throw new Error("driver");
            }),
        /driver/,
    );
});

test("a program that stops with a panic keeps its name and the others keep their results", () => {
    const rows = [1, 2, 1, 2].map((count, i) => ({ name: "row-" + i, calls: new Array(count) }));
    const line = (row, call) => (call ? "" : `#${row}\n`) + JSON.stringify({ gives: row * 10 + call }) + "\n";
    const starts = [];
    const { answers, stopped } = runRows(rows, first => {
        starts.push(first);
        if (first === 0) {
            return { status: 101, stdout: line(0, 0) + "#1\n", stderr: "overflow\n" };
        }
        if (first === 2) {
            return { status: 101, stdout: line(2, 0), stderr: "live blocks\n" };
        }
        return { status: 0, stdout: line(3, 0) + line(3, 1), stderr: "" };
    });
    assert.deepEqual(starts, [0, 2, 3]);
    assert.deepEqual(answers, [[{ gives: 0 }], null, null, [{ gives: 30 }, { gives: 31 }]]);
    assert.deepEqual(
        [...stopped],
        [
            [1, "overflow"],
            [2, "live blocks"],
        ],
    );
    const failures = [];
    assert.deepEqual(
        groups(rows, () => ({ answers, stopped }), failures),
        answers,
    );
    assert.deepEqual(failures, ["row-1 overflow", "row-2 live blocks"]);
});

// The normal call runner selects only the entry points it invokes.
// Select the other public entries too and compile them alongside their callers.
test("public projections are emitted even when the client calls only their wrappers", async () => {
    const { found } = await shared("comparison/judge.mjs");
    const { compareCalls } = await shared("comparison/compare.mjs");
    const publicCompiler = engine();
    const remaining = new Set([
        "public-scalar-origin-in-returned-view",
        "owned-receiver-through-interface",
        "public-function-input",
        "public-text-borrow",
        "public-unicode-field",
        "public-async-change-before-wait",
    ]);
    const rows = [];
    for (const { name, content } of await calledCases()) {
        if (!remaining.has(content.name)) {
            continue;
        }
        remaining.delete(content.name);
        const { project, program, differences } = found(publicCompiler, content);
        assert.deepEqual(differences, [], name);
        const requested = content.accepted.map(call => ({ call }));
        const output = await publicCompiler.emit(project, requested, program);
        assert.equal(output.failed, undefined, name + " " + output.failed);
        const entries = output.manifest.exports;
        assert.deepEqual(entries.map(e => e.name).sort(), [...content.accepted].sort(), name);
        rows.push({ name, calls: content.calls, output });
    }
    assert.deepEqual([...remaining], []);
    const answers = runAll(rows.map(({ name, calls, output }) => ({ name, calls: requests(calls), output })));
    assert.equal(answers.length, rows.length);
    rows.forEach((row, i) => assert.deepEqual(compareCalls(row.calls, answers[i]), [], row.name));
});

function returnedLoans() {
    const cases = [];
    function add(name, source) {
        const content = { source, library: true, accepted: ["run"], calls: [{ call: "run", with: [], gives: 4 }] };
        cases.push({ name: "rust/returned-loans:" + name, content });
    }
    for (const [name, type, guard] of [
        ["union", "A | B", "if (!is<A>(x)) return 0;"],
        ["optional", "A | null", "if (x === null) return 0;"],
        ["plain", "A", ""],
        ["holder", "A | B", "if (!is<A>(x)) return 0;"],
    ]) {
        const held = name === "holder";
        const destination = held ? "p.v" : "p";
        add(name, [
            "class C { n: int32; constructor(n: int32) { this.n = n; } }",
            "type A = { a: int32, v: C }; type B = { v: C, z: string };",
            held ? "class Edit { v: mut<int32, v>; constructor(v: mut<int32>) { this.v = v; } }" : "",
            held
                ? "function pick(c: mut<C>): Edit { return new Edit(c.n); }"
                : "function pick(c: mut<C>): mut<int32> { return c.n; }",
            "function f(x: mut<" + type + ">): int32 { " + guard,
            held ? "let p = pick(x.v);" : "let p: mut<int32> = pick(x.v);",
            destination + " = 1; const s = x.a; " + destination + " = s + 1; return " + destination + "; }",
            "export function run(): int32 { let x: " + type + " = { a: 3, v: new C(2) }; return f(x); }",
        ]);
    }
    for (const local of [true, false]) {
        for (const first of [true, false]) {
            const order = first ? "write-first" : "read-first";
            const parameters = first ? "x: mut<int32>, n: int32" : "n: int32, x: mut<int32>";
            const argumentsOfCall = first ? "a.left, a.right.count" : "a.right.count, a.left";
            const setup = "let a: Pair = { left: 1, right: { count: 3 } };";
            add((local ? "local-" : "target-") + order, [
                "type Side = { count: int32 }; type Pair = { left: int32, right: Side };",
                "function bump(" + parameters + "): void { x = x + n; }",
                local ? "export function run(): int32 { " + setup : "function change(a: mut<Pair>): int32 {",
                "bump(" + argumentsOfCall + "); return a.left; }",
                local ? "" : "export function run(): int32 { " + setup + " return change(a); }",
            ]);
        }
    }
    add("indexed loan across length read", [
        "class Item { n: int32; constructor(n: int32) { this.n = n; } }",
        "export function run(): int32 { let m = [new Item(3)];",
        "const p: borrow<Item> = m[0]; const n = m.len(); return p.n + int32(n); }",
    ]);
    return cases;
}

test("modules in a circle share one record and one tagged union", () => {
    const input = sourceProject(false);
    api.addModule(
        input,
        "project",
        "left.ts",
        Buffer.from(`
import { visit } from "./right";
export type Row = { n: int32 };
export type Choice = int32 | string;
export function read(row: Row, item: Choice): int32 {
    if (is<string>(item)) return -row.n;
    return row.n + item;
}
export function run(n: int32, text: boolean): int32 {
    const row: Row = { n };
    const item: Choice = text ? "yes" : 7;
    return visit(row, item);
}`),
    );
    api.addModule(
        input,
        "project",
        "right.ts",
        Buffer.from(`
import { read, type Row, type Choice } from "./left";
export function visit(row: Row, item: Choice): int32 { return read(row, item); }`),
    );
    api.addRoot(input, "project", "left.ts");
    const { assembly, diagnostics } = api.checkSource(input);
    assert.ok(assembly, JSON.stringify(diagnostics));
    const options = api.createOptions();
    api.programEntries(assembly.program).forEach((_, i) => api.selectEntry(options, i));
    const { project, diagnostic } = api.emitRust(assembly, options);
    assert.equal(diagnostic, null, JSON.stringify(diagnostic));
    const types = project.files.find(file => file.path === "tsonic_types.rs").text;
    assert.equal(types.match(/pub struct Row\b/g)?.length, 1, types);
    assert.equal(types.match(/pub enum Union_\d+\b/g)?.length, 1, types);
    runClient(
        project,
        `
fn main() {
    assert_eq!(library::run(4, true), -4);
    assert_eq!(library::run(4, false), 11);
}`,
    );
});

// Only an overload collision within one exporting root requires single selections.
// Other refusals, including a refused single entry, fail the test.
function additional(rows, name) {
    return {
        emit(assembly, positions) {
            if (!positions.length) {
                return null;
            }
            const options = api.createOptions();
            for (const position of positions) {
                api.selectEntry(options, position);
            }
            return { ...selected(assembly, options), multiple: positions.length > 1 };
        },
        single(output) {
            return (
                output === null ||
                (output.multiple &&
                    output.diagnostic?.code === "RUST_EXPORT" &&
                    output.diagnostic.message.startsWith("Repeated at choice "))
            );
        },
        check({ project, diagnostic }) {
            if (diagnostic !== null) {
                return diagnostic.code + " " + diagnostic.message;
            }
            rows.push({ name, output: project, calls: [] });
            return null;
        },
    };
}

// Cargo checks every library that was written, also when others were not, and both lists stand in one report.
function report(context, rows, failures, kind) {
    assert.ok(rows.length);
    runAll(rows, undefined, failures);
    context.diagnostic(rows.length + " " + kind + " libraries");
    assert.equal(failures.length, 0, failures.length + " findings\n" + failures.join("\n"));
}

test("Cargo checks accepted original libraries without calls", async context => {
    const { readCases } = await shared("read.mjs");
    const { found } = await shared("comparison/judge.mjs");
    const compiler = engine();
    const rows = [];
    const failures = [];
    const uncalled = (await readCases()).filter(row => row.content.accepted?.length && row.content.calls === undefined);
    for (const { name, content } of part(uncalled)) {
        const { program: assembly, differences } = found(compiler, content);
        if (differences.length) {
            failures.push(name + " " + differences.join(" "));
            continue;
        }
        const check = additional(rows, name);
        const positions = [...api.programEntries(assembly.program).keys()];
        assert.ok(positions.length, name);
        const output = check.emit(assembly, positions);
        const outputs = check.single(output) ? positions.map(position => check.emit(assembly, [position])) : [output];
        for (const each of outputs) {
            const refused = check.check(each);
            if (refused !== null) {
                failures.push(name + " " + refused);
            }
        }
    }
    report(context, rows, failures, "original");
});

test("Cargo checks each additional entry exposed by shared inline cases", async context => {
    const { readCases } = await shared("read.mjs");
    const rows = [],
        failures = [];
    for (const row of part(await readCases())) {
        const { wrong } = await everyOutput(caseApi, [row], additional(rows, row.name));
        failures.push(...wrong);
    }
    report(context, rows, failures, "additional");
});

test("an owned four-arm union narrows to one optional payload before the call", () => {
    const input = sourceProject(
        false,
        `
class A { n: int32; constructor(n: int32) { this.n = n; } }
class B { m: int32; constructor(m: int32) { this.m = m; } }
function take(a: owned<A | null>): int32 { return a === null ? 7 : a.n; }
function one(x: owned<A | B | string | null>): int32 {
    if (is<B>(x)) return x.m;
    if (is<string>(x)) return 5;
    return take(move(x));
}
export function run(kind: int32): int32 {
    if (kind === 0) return one(null);
    if (kind === 1) return one(new A(1));
    if (kind === 2) return one(new B(2));
    return one("text");
}`,
    );
    const checked = api.checkSource(input);
    assert.ok(checked.assembly, JSON.stringify(checked.diagnostics));
    const options = api.createOptions();
    api.selectNamedEntry(options, 0, "run");
    const { project, diagnostic } = selected(checked.assembly, options);
    assert.equal(diagnostic, null);
    runClient(
        project,
        `
fn main() {
    assert_eq!(library::run(0), 7);
    assert_eq!(library::run(1), 1);
    assert_eq!(library::run(2), 2);
    assert_eq!(library::run(3), 5);
}
`,
    );
});

test("a present or fallback Mark is acquired and ended exactly once", async () => {
    const cases = [];
    for (const nested of [false, true]) {
        const fallback = nested ? "maybe(!on) ?? new Mark(6)" : "new Mark(6)";
        const content = {
            library: true,
            boundary: true,
            ambient: { app: ["lang:all"] },
            accepted: ["run"],
            source: [
                'import { record, notes } from "./boundary";',
                "class Mark {",
                "    n: int32;",
                "    constructor(n: int32) { this.n = n; }",
                "    @drop end(this: mut<Mark>): void { record(this.n); }",
                "}",
                "function maybe(on: boolean): Mark | null { return on ? new Mark(3) : null; }",
                "function useMark(on: boolean): void {",
                "    const got: Mark = maybe(on) ?? " + fallback + ";",
                "    record(got.n + 10);",
                "}",
                "export function run(on: boolean): int32[] { useMark(on); return notes(); }",
            ],
            calls: [
                { call: "run", with: [true], gives: [13, 3] },
                { call: "run", with: [false], gives: nested ? [13, 3] : [16, 6] },
            ],
        };
        cases.push({ name: nested ? "rust/coalesce:nested" : "rust/coalesce:plain", content });
    }
    const { ran, wrong } = await runCalls(engine(), cases, { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, cases.length);
});

test("a nested choice borrows its selected local through the consuming call", async () => {
    const content = {
        library: true,
        ambient: { app: ["lang:all"] },
        accepted: ["run"],
        source: [
            "interface Shape { area(): int32; }",
            "class A implements Shape { area(): int32 { return 1; } }",
            "class B implements Shape { area(): int32 { return 2; } }",
            "function readArea(s: Shape): int32 { return s.area(); }",
            "export function run(first: boolean, second: boolean): int32 {",
            "    return readArea(first ? (second ? new A() : new B()) : new A());",
            "}",
        ],
        calls: [
            { call: "run", with: [true, true], gives: 1 },
            { call: "run", with: [true, false], gives: 2 },
            { call: "run", with: [false, false], gives: 1 },
        ],
    };
    const cases = [{ name: "rust/choices:borrowed-owner", content }];
    const { ran, wrong } = await runCalls(engine(), cases, { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

test("a discarded call releases its result once before the next effect", async () => {
    const content = {
        library: true,
        boundary: true,
        ambient: { app: ["lang:all"] },
        accepted: ["run"],
        source: [
            'import { record, notes } from "./boundary";',
            "class Token {",
            "    id: int32;",
            "    constructor(id: int32) { this.id = id; }",
            "    @drop end(this: mut<Token>): void { record(this.id); }",
            "}",
            "function make(id: int32): Token {",
            '    if (id === 0) throw new Error("failed");',
            "    return new Token(id);",
            "}",
            "function consume(first: owned<Token>, next: int32): void { record(next); }",
            'function stop(): never { throw new Error("stop"); }',
            "export function run(id: int32): int32[] {",
            "    try {",
            "        make(id);",
            "        record(9);",
            "        consume(make(4), stop());",
            "    } catch (error) { record(8); }",
            "    return notes();",
            "}",
        ],
        calls: [
            { call: "run", with: [2], gives: [2, 9, 4, 8] },
            { call: "run", with: [0], gives: [8] },
        ],
    };
    const cases = [{ name: "rust/calls:discard-on-production", content }];
    const { ran, wrong } = await runCalls(engine(), cases, { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

test("a reused closure takes its owner, restores the field and releases the last occupant", async () => {
    const content = {
        library: true,
        boundary: true,
        ambient: { app: ["lang:all"] },
        accepted: ["run"],
        source: [
            'import { record, notes } from "./boundary";',
            "class Item {",
            "    n: int32;",
            "    constructor(n: int32) { this.n = n; }",
            "    @drop end(this: mut<Item>): void { record(this.n); }",
            "}",
            "function advance(n: int32): void {",
            "    let item = new Item(n);",
            "    let next = move((): int32 => {",
            "        const old = move(item);",
            "        item = new Item(old.n + 1);",
            "        return item.n;",
            "    });",
            "    record(next() + 10);",
            "    record(next() + 10);",
            "}",
            "export function run(n: int32): int32[] { advance(n); return notes(); }",
        ],
        calls: [{ call: "run", with: [1], gives: [1, 12, 2, 13, 3] }],
    };
    const cases = [{ name: "rust/captures:release-restored-owner", content }];
    const { ran, wrong } = await runCalls(engine(), cases, { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, cases.length);
});
