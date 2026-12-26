import assert from "node:assert/strict";
import test from "node:test";
import { engine, shared } from "../support/adapter.mjs";
import { interpreterCases } from "../support/miri.mjs";
import { groups, runAll } from "../support/join.mjs";

const { calledCases, runCalls } = await shared("runner.mjs");

// Only observed temporary refusals belong here. Unrun cases remain required.
const pending = [];

test("shared calls agree with the case results and pending inventory", async context => {
    const cases = interpreterCases(await calledCases(), context);
    const { ran, wrong } = await runCalls(engine(), cases, { runAll, pending });
    context.diagnostic(ran + " cases ran");
    assert.ok(ran > 0);
    assert.equal(wrong.length, 0, wrong.join("\n"));
    assert.equal(ran + pending.length, cases.length);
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
        ["hook", pair("", "@drop end(this: mut<this>): void {}")],
        ["record", read("{ name: `ten${divisor}`, value: 10 / divisor }")],
    ]) {
        const calls = [{ call: "read", with: [0], gives: -1 }, { call: "read", with: [2], gives: 5 }];
        const content = { library: true, accepted: ["read"], source, calls };
        const { project, program, differences } = found(compiler, content);
        assert.deepEqual(differences, [], name);
        const output = await compiler.emit(project, calls, program);
        assert.equal(output.failed, undefined, name);
        rows.push({ name, output, calls });
    }
    const answers = runAll(rows);
    for (const result of answers) assert.deepEqual(result, [{ gives: -1 }, { gives: 5 }]);
});

test("rejected Rust crates keep their names and later cases still run", () => {
    const rows = Array.from({ length: 34 }, (_, i) => ({ name: "row-" + i }));
    const seen = [];
    assert.throws(() => groups(rows, batch => {
        seen.push(batch.map(row => row.name));
        if (seen.length === 1) return { rejected: new Map([[0, "first"], [31, "last"]]) };
        if (seen.length === 2) return { rejected: new Map([[1, "second"]]) };
        return { answers: batch.map(() => []) };
    }), /row-0 first[\s\S]*row-31 last[\s\S]*row-2 second/);
    assert.deepEqual(seen.map(row => row.length), [32, 30, 29, 2]);
    assert.deepEqual(seen.at(-1), ["row-32", "row-33"]);
    assert.throws(() => groups(rows, () => { throw new Error("driver"); }), /driver/);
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
        if (!remaining.has(content.name)) continue;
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
    const answers = runAll(rows);
    assert.equal(answers.length, rows.length);
    rows.forEach((row, i) => assert.deepEqual(compareCalls(row.calls, answers[i]), [], row.name));
});
