import assert from "node:assert/strict";
import { test } from "node:test";
import { current } from "./current.mjs";
import { formOf } from "./forms.mjs";
import { intended, reasonOf } from "./intended.mjs";
import { judge } from "./judge.mjs";
import { readCases } from "./read.mjs";
import { calledCases, runCalls } from "./runner.mjs";

const cases = new Map((await readCases()).map(({ name, content }) => [name, content]));

test("the differences of 0.2.0 are those of cases that exist", () => {
    assert.deepEqual([...intended.keys()].filter(name => !cases.has(name)), []);
});

test("an entry explains only the outcome of 0.2.0 that it lists", async () => {
    const name = "constants/later-instances:in-an-arrow-that-another-function-calls", entry = intended.get(name);
    const stopped = async text => (await judge({ check() { throw new Error(text); } }, cases.get(name))).failed;
    assert.equal(reasonOf(entry, await stopped("Expired activation")), entry.reason);
    assert.deepEqual([reasonOf(entry, await stopped("Unrelated error")), reasonOf(entry, undefined)], [null, null]);
    assert.deepEqual([reasonOf("known", undefined), reasonOf("known", await stopped("Unrelated error")), reasonOf(undefined, undefined)], ["known", null, null]);
});

test("a form is the reason only where it stands, and with the code that 0.2.0 gives there", () => {
    const text = "export function run(b: boolean): int32 { switch (b) { } return 1; }\nfunction open() { return 1; }", key = ["app", "entry"];
    const modules = [{ instance: "app", module: "entry", text }], finding = (code, at, module = key) => ({ code, module, start: text.indexOf(at), end: text.indexOf(at) + at.length });
    const of = (was, is = { accepted: ["run"] }) => formOf(modules, { refused: was }, is);
    assert.match(of([finding("SYN06", "switch")]), /section 5/);
    assert.match(of([finding("SYN03", "{ return 1; }")]), /section 8/);
    assert.match(of([finding("BODY02", "b"), finding("SYN06", "switch")], { refused: [finding("BODY02", "b")] }), /section 5/);
    for (const other of [finding("SYN03", "switch"), finding("SYN06", "(b) {"), finding("SYN03", "{ switch"), finding("SYN06", "switch", ["app", "x"])]) {
        assert.equal(of([other]), null);
    }
    assert.equal(of([finding("BODY02", "b"), finding("SYN06", "switch")]), null);
    // The bar of a union in a bound, and not one in another type.
    const union = "function f<T extends int8 | int16>(x: T, y: int8 | null): T { return x; }", bar = at => ({ code: "SYN03", module: key, start: at, end: at + 1 });
    const from = at => formOf([{ instance: "app", module: "entry", text: union }], { refused: [bar(at)] }, { accepted: [] });
    assert.match(from(union.indexOf("|")), /section 9/);
    assert.equal(from(union.lastIndexOf("|")), null);
    // A name that 0.2.0 does not know, as a type and as a value, and not a name that nobody has.
    const named = "function f(m: Map<string, int32>, x: mut<int32>): void { replace(x, repeat(1)); }";
    const unknown = (code, word) => formOf([{ instance: "app", module: "entry", text: named }],
        { refused: [{ code, module: key, start: named.indexOf(word), end: named.indexOf(word) + word.length }] }, { accepted: [] });
    assert.match(unknown("BIND02", "Map"), /`Map`/);
    assert.match(unknown("BIND04", "replace"), /section 11/);
    assert.equal(unknown("BIND04", "repeat"), null);
    assert.equal(unknown("LOCAL01", "replace"), null);
    assert.equal(formOf(modules, { accepted: ["run"] }, { refused: [] }), null);
});

test("the cases that wait for a target are exactly those of its list", async () => {
    const rows = (await calledCases()).slice(0, 3), names = rows.map(row => row.name);
    const texts = ["MOJO_UNSUPPORTED This target does not have it yet: x", "MOJO_LINK no link", "MOJO_UNSUPPORTED This target does not have it yet: y"];
    const run = pending => {
        let next = 0;
        return runCalls({ ...current, emit: () => ({ failed: texts[next++] }) }, rows, { pending, runAll: () => [] });
    };
    const failed = names[1] + " not emitted: MOJO_LINK no link";
    assert.deepEqual(await run([names[0], names[2]]), { ran: 0, wrong: [failed] });
    assert.deepEqual((await run([names[0], names[0], names[1]])).wrong, [failed, "a name is twice in the list of the cases that wait",
        names[1] + " is in the list and does not wait", names[2] + " waits and is not in the list"]);
});

test("a checked program reaches emission once and every call has one answer", async () => {
    const row = { name: "one", content: { library: true, source: "export function f(): void {}", accepted: ["f"], calls: [{ call: "f" }] } };
    for (const count of [0, 1, 2]) {
        let checked = 0, emitted = 0, seen;
        const compiler = {
            ...current,
            prepare(project) {
                checked += 1;
                const result = current.prepare(project);
                seen = result.program;
                return result;
            },
            emit(project, calls, program) {
                emitted += 1;
                assert.ok(program && program === seen);
                return {};
            },
        };
        const result = await runCalls(compiler, [row], { runAll: () => [Array(count).fill({})] });
        assert.deepEqual([checked, emitted, result.ran, result.wrong.length], [1, 1, 1, count === 1 ? 0 : 1]);
    }
});

test("every case has the outcome that it says", async () => {
    const wrong = [];
    for (const [name, content] of cases) {
        const { result, differences } = await judge(current, content);
        if (result !== "agrees") wrong.push(name + " " + result + " " + differences.join("; "));
    }
    assert.deepEqual(wrong, []);
});

test("generated programs use the pending list and have exactly one answer per call", async () => {
    const { runSet } = await import("./generated/run.mjs");
    const source = "export function run(): int32 { return 1; }";
    const cases = [{ name: "one", source }, { name: "two", source }];
    const compiler = { ...current, emit: () => ({}) };
    const output = { runAll: rows => rows.map(() => [{ gives: 1 }]) };
    const listed = { ...output, pending: ["two"] };
    await assert.rejects(runSet(compiler, cases, listed), /two is in the list and does not wait/);
    let next = 0;
    const waiting = { ...current, emit: () => ++next === 2 ? { failed: "TEST_UNSUPPORTED missing" } : {} };
    const { answers, counts } = await runSet(waiting, cases, listed);
    assert.deepEqual([...answers.keys()], ["one"]);
    assert.deepEqual(counts, { programs: 2, calls: 1, refused: 0 });
    for (const result of [[], [{}, {}], [{ failed: "build" }]]) {
        await assert.rejects(runSet(compiler, cases, { runAll: rows => rows.map(() => result) }), /one/);
    }
});
