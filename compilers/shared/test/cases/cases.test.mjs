import assert from "node:assert/strict";
import { test } from "node:test";
import { evaluationProblems } from "./evaluation.mjs";
import * as host from "@tsonic/host";
import { describedAttribute } from "./attributes.mjs";
import { compiler as using, current, outcomeOf } from "./current.mjs";
import { judge } from "./comparison/judge.mjs";
import { applicationRules, applications } from "../../../../tests/programs/applications/run.mjs";
import { corpusRules, limits } from "./read.mjs";
import { calledCases, everyOutput, runCalls } from "./runner.mjs";

const rules = await corpusRules();
const cases = new Map(rules.flatMap(rule => rule.cases).map(({ name, content }) => [name, content]));

function missingRuns(groups, references) {
    const linked = new Set();
    const accepted = new Map();
    for (const group of groups) {
        for (const { name, content } of group.cases) {
            if (content.accepted === undefined) {
                continue;
            }
            assert.ok(!accepted.has(name), "ambiguous case " + name);
            accepted.set(name, group);
        }
    }
    for (const [application, names] of references) {
        assert.ok(applications.includes(application), "unknown application " + application);
        assert.ok(names.length > 0, "empty list of rules for " + application);
        for (const name of names) {
            assert.ok(accepted.has(name), "unknown accepted case " + name);
            linked.add(accepted.get(name));
        }
    }
    const missing = [];
    for (const group of groups) {
        const identity = group.file + " " + group.rule;
        const positive = group.cases.some(({ content }) => content.accepted !== undefined);
        const runs = linked.has(group) || group.cases.some(({ content }) => content.calls?.length > 0);
        if (group.noRuntime !== undefined) {
            assert.ok(positive && !runs && typeof group.noRuntime === "string" && group.noRuntime.trim(), identity);
        } else if (positive && !runs) {
            missing.push(identity);
        }
    }
    return missing;
}

test("an imported marker accepts a constant and a named argument through an alias", () => {
    assert.deepEqual(outcomeOf(host, describedAttribute(host)), { accepted: ["run"] });
});

test("each budget has one pair of boundary checks", () => {
    const selected = [...cases.values()].flatMap(row => row.cuts ?? []);
    assert.deepEqual(selected.sort(), Object.keys(limits).sort());
});

test("each rule with an accepted case runs on every target", () => {
    assert.deepEqual(missingRuns(rules, applicationRules), []);
});

test("a rule loses its observation when its last call or application goes away", () => {
    const content = { accepted: ["f"], calls: [{ call: "f", gives: 3 }] };
    const group = { file: "a", rule: "addition", cases: [{ name: "a:sum", content }] };
    const linked = new Map([["primes", ["a:sum"]]]);
    assert.deepEqual(missingRuns([group], []), []);
    content.calls = [];
    assert.deepEqual(missingRuns([group], []), ["a addition"]);
    assert.deepEqual(missingRuns([group], linked), []);
    assert.throws(() => missingRuns([], linked), /unknown accepted case/);
    assert.throws(() => missingRuns([group, group], linked), /ambiguous case/);
    assert.throws(() => missingRuns([group], [["absent", ["a:sum"]]]), /unknown application/);
    assert.deepEqual(missingRuns([{ ...group, noRuntime: "Only during compilation." }], []), []);
    assert.throws(() => missingRuns([{ ...group, cases: [], noRuntime: "Only during compilation." }], []));
    assert.throws(() => missingRuns([{ ...group, noRuntime: "  " }], []));
    assert.throws(() => missingRuns([{ ...group, noRuntime: "Only during compilation." }], linked));
});

test("a compiler failure cannot take the place of a refusal or an acceptance", async () => {
    const broken = {
        check() {
            throw new Error("Expired activation");
        },
    };
    for (const name of [
        "constants/applications/deferred:in-an-arrow-that-another-function-calls",
        "syntax/source-surfaces:unknown-escapes-have-exact-source-1",
    ]) {
        const content = cases.get(name);
        assert.ok(content, name);
        const result = await judge(broken, content);
        assert.equal(result.result, "differs");
        assert.match(result.failed, /Expired activation/);
    }
});

test("the cases that wait for a target are exactly those of its list", async () => {
    const rows = (await calledCases()).slice(0, 3),
        names = rows.map(row => row.name);
    const texts = [
        "MOJO_UNSUPPORTED This target does not have it yet: x",
        "MOJO_LINK no link",
        "MOJO_UNSUPPORTED This target does not have it yet: y",
    ];
    const run = pending => {
        let next = 0;
        return runCalls({ ...current, emit: () => ({ failed: texts[next++] }) }, rows, { pending, runAll: () => [] });
    };
    const failed = names[1] + " not emitted: MOJO_LINK no link";
    assert.deepEqual(await run([names[0], names[2]]), { ran: 0, wrong: [failed] });
    assert.deepEqual((await run([names[0], names[0], names[1]])).wrong, [
        failed,
        "a name is twice in the list of the cases that wait",
        names[1] + " is in the list and does not wait",
        names[2] + " waits and is not in the list",
    ]);
});

test("a checked program reaches emission once and every call has one answer", async () => {
    const row = {
        name: "one",
        content: { library: true, source: "export function f(): void {}", accepted: ["f"], calls: [{ call: "f" }] },
    };
    for (const count of [0, 1, 2]) {
        let checked = 0,
            emitted = 0,
            seen;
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

test("a smaller budget cannot replace the ordinary program or silently change its result", async () => {
    const content = {
        library: true,
        source: "export function f(): void {}",
        accepted: ["f"],
        cuts: ["bytes"],
        calls: [{ call: "f" }],
    };
    const ordinary = { accepted: ["f"] },
        program = {},
        tried = new Set();
    let calls = 0;
    const run = smallest =>
        judge(
            {
                prepare: () => ({ program, outcome: ordinary }),
                check({ limits }) {
                    tried.add(limits.bytes);
                    if (limits.bytes < 7) {
                        return { limited: { dimension: "bytes" } };
                    }
                    return limits.bytes === 7 ? smallest : ordinary;
                },
                call(project, inputs, checked) {
                    assert.equal(checked, program);
                    assert.equal(project.limits.bytes, limits.bytes);
                    calls++;
                    return { calls: [{}] };
                },
            },
            content,
        );
    assert.equal((await run(ordinary)).result, "agrees");
    assert.ok(tried.has(6) && tried.has(7));
    assert.match((await run({ accepted: [] })).differences[0], /smallest bytes of 7/);
    assert.equal(calls, 1);
});

test("the parse check waits for emission, selection and inspection of each callable entry", async () => {
    const content = { source: "function a(): void {} function b(): void {}", accepted: true };
    const inspected = [];
    const result = await everyOutput(host, [{ name: "both", content }], {
        async emit(program, positions) {
            return positions;
        },
        async single(positions) {
            return positions.length > 1;
        },
        async check([position]) {
            inspected.push(position);
            return position === 1 ? "bad output" : null;
        },
    });
    assert.deepEqual(inspected, [0, 1]);
    assert.deepEqual(result, { emitted: 1, wrong: ["both bad output"] });
});

test("emission takes three arguments and a native caller receives only call inputs", async () => {
    const source = "export function f(n: int32): int32 { return n; }";
    const calls = [
        { call: "f", with: [4], gives: 4 },
        { call: "f", with: [5], gives: 5 },
    ];
    const content = { library: true, source, accepted: ["f"], calls };
    const requests = [
        { call: "f", with: [4] },
        { call: "f", with: [5] },
    ];
    const engine = using(host, (...args) => {
        assert.equal(args.length, 3);
        assert.deepEqual(args.slice(1), [0, ["f"]]);
        return {};
    });
    const runAll = ([row]) => {
        assert.deepEqual(row.calls, requests);
        return [[{ gives: 4 }, { gives: 6 }]];
    };
    const result = await runCalls(engine, [{ name: "one", content }], { runAll });
    assert.match(result.wrong[0], /call 2 f/);
});

test("the refused start has a separate JavaScript result and neither result reaches the caller", async () => {
    const name = "concurrency/async/background:refused-release";
    const content = cases.get(name);
    const engine = using(host, () => ({}));
    const native = [{ throws: "release failed" }, { gives: [1, 2] }];
    const js = [{ throws: "start refused" }, { gives: [1] }];
    async function compare(target, actual) {
        const runAll = ([row]) => {
            assert.deepEqual(row.calls, [{ call: "run" }, { call: "events" }]);
            return [actual];
        };
        const result = await runCalls(engine, [{ name, content }], { target, runAll });
        assert.equal(result.ran, 1);
        return result.wrong;
    }
    assert.deepEqual(await compare("js", js), []);
    assert.deepEqual(await compare("rust", native), []);
    assert.equal((await compare("js", native)).length, 2);
    assert.equal((await compare("rust", js)).length, 2);
});

test("the common caller constructs the empty list of a program class", async () => {
    const sample = cases.get("arrays/element-lifetimes:cleared-only-use");
    assert.ok(sample.calls.length && sample.calls.every(row => row.with === undefined));
    assert.equal((await judge(current, sample)).result, "agrees");
    assert.deepEqual(evaluationProblems(sample), []);
});

test("every case has the outcome that it says", async () => {
    const wrong = [];
    for (const [name, content] of cases) {
        const { result, differences } = await judge(current, content);
        if (result !== "agrees") {
            wrong.push(name + " " + result + " " + differences.join("; "));
        }
    }
    assert.deepEqual(wrong, []);
});

test("every call gives its answer in the interpreter or its exact refusal at the requesting constant", t => {
    const wrong = [];
    let evaluated = 0,
        refused = 0;
    for (const [name, content] of cases) {
        if (!content.calls) {
            continue;
        }
        for (const call of content.calls) {
            if (call.evaluation === undefined) {
                evaluated++;
            } else {
                refused++;
            }
        }
        for (const problem of evaluationProblems(content)) {
            wrong.push(name + " " + problem);
        }
    }
    assert.deepEqual(wrong, []);
    assert.ok(evaluated > 1400, evaluated + " calls");
    t.diagnostic(`${evaluated} calls evaluated, ${refused} refused at compile time`);
});

test("the shared checker publishes closed union views and reports each wait with a live guard once", async () => {
    const { prepare } = await import("./generated/run.mjs");
    const { unionPrograms } = await import("./generated/unions.mjs");
    const { combinations } = await import("./generated/combinations.mjs");
    for (const { name, source } of unionPrograms()) {
        const checked = prepare(current, source);
        assert.ok(checked.program, name + " " + JSON.stringify(checked.outcome));
    }
    const guards = combinations(false).filter(row => row.name.startsWith("guard / ") && row.refused);
    assert.equal(guards.length, 2);
    for (const { name, source, turn, boundary, refused } of guards) {
        const { outcome } = prepare(current, source, turn, boundary);
        const errors = outcome.refused;
        assert.deepEqual(
            errors?.map(row => row.code),
            refused,
            name,
        );
        assert.deepEqual(
            errors.map(row => source.slice(row.start, row.end)),
            [turn ? "await later()" : "yield 8;"],
            name,
        );
        for (const error of errors) {
            const [declaration] = error.related;
            assert.equal(source.slice(declaration.start, declaration.end), "let held = new Guard<int32>(gate);", name);
        }
    }
});

test("generated programs use the pending list and have exactly one answer per call", async () => {
    const { runSet } = await import("./generated/run.mjs");
    const source = "export function run(): int32 { return 1; }";
    const cases = [
        { name: "one", source },
        { name: "two", source },
    ];
    const compiler = { ...current, emit: () => ({}) };
    const output = { runAll: rows => rows.map(() => [{ gives: 1 }]) };
    const listed = { ...output, pending: ["two"] };
    await assert.rejects(runSet(compiler, [...cases, cases[0]], output), /duplicate program one/);
    await assert.rejects(runSet(compiler, cases, listed), /two is in the list and does not wait/);
    let next = 0;
    const waiting = { ...current, emit: () => (++next === 2 ? { failed: "TEST_UNSUPPORTED missing" } : {}) };
    const { answers, counts } = await runSet(waiting, cases, listed);
    assert.deepEqual([...answers.keys()], ["one"]);
    assert.deepEqual(counts, { programs: 2, calls: 1, refused: 0 });
    const unsupported = { ...current, emit: () => ({ failed: "TEST_UNSUPPORTED missing" }) };
    await assert.rejects(runSet(unsupported, cases, { ...output, pending: ["one", "two"] }), /at least one program/);
    const refused = [{ name: "bad", source: "export function run(): int32 { return false; }", refused: true }];
    await assert.rejects(runSet(compiler, refused, output), /at least one program/);
    for (const result of [[], [{}, {}], [{ failed: "build" }]]) {
        await assert.rejects(runSet(compiler, cases, { runAll: rows => rows.map(() => result) }), /one/);
    }
});
