import assert from "node:assert/strict";
import test from "node:test";
import { engine, shared } from "../../support/adapter.mjs";
import { runAll } from "../../support/join.mjs";

// Each union program contains the full matrix of arm conversions.
function runUnions(rows) {
    return rows.flatMap(row => runAll([row]));
}

function runForms(rows) {
    const results = [];
    for (let i = 0; i < rows.length; i += 8) {
        results.push(...runAll(rows.slice(i, i + 8)));
    }
    return results;
}

const { runSet } = await shared("generated/run.mjs");
const taskForms = {
    boundary: false,
    start: 'async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }',
    close: "const t = start();",
    await: () => "",
};
const { compareForms } = await shared("generated/forms/programs.mjs");
const { base, sequences, hash, compareReleases } = await shared("generated/releases.mjs");
const { chains, compareChains, compareTrees } = await shared("generated/chains.mjs");
const { compareConstants } = await shared("generated/constants.mjs");
const { compareUnions } = await shared("generated/unions.mjs");
const { compareCombinations, compareImmediateClear, compareStoredTasks } = await shared("generated/combinations.mjs");
const full = process.env.TSONIC_FULL === "1";

const tasks = {
    modules: { turn: true },
    source: `import { later as none } from "./turn";
async function fail(id: owned<int32>): Task<void> { try { await none(); } finally { throw new Error(\`\${id}\`); } }
async function wait(id: owned<int32>, bad: owned<boolean>): Task<void> {
    try { await none(); } finally { record(id); if (bad) throw new Error(\`\${id}\`); }
}
class Wait { task: Task<void>; constructor(id: int32, bad: boolean) { this.task = wait(id, bad); } }`,
};

test("a settled failure resumes inline but a pending turn suspends the caller", async () => {
    const { judge } = await shared("../escapes/unions/judge.mjs");
    const source = `import { record, notes } from "./boundary";
async function fail(): Task<void> { throw new Error("stop"); }
async function child(): Task<void> { try { await fail(); } catch { record(1); } }
export async function run(way: int32): Task<string> {
    const task = child();
    record(2);
    await move(task);
    record(3);
    let text = "";
    for (const event of notes()) { text = \`\${text}\${event}\`; }
    return text;
}`;
    const queued = judge(source, 1).gives;
    const inline = judge(source, 1, { inlineReady: true }).gives;
    assert.deepEqual(queued, [{ gives: "213" }]);
    assert.deepEqual(inline, [{ gives: "123" }]);
    const suspended =
        'import { later } from "./turn";\n' + source.replace("await fail();", "await later(); await fail();");
    const sample = (name, source, turn, expected) => ({
        name,
        source,
        boundary: true,
        turn,
        calls: [{ call: "run", with: [0], ...expected[0] }],
    });
    await runSet(engine(), [sample("settled", source, false, inline), sample("pending", suspended, true, queued)], {
        runAll,
    });
});

// The failing release cancels the jump. The outer owner must still be
// live at the catch, and is released once after the continuation.
function resumed(jump, nested, mode) {
    const task = mode === "task",
        generator = mode === "generator";
    const action = jump === "return" ? "return 3;" : jump + ";";
    const inner = `try { const bad = new Hook(2, true); if (go) ${action} } finally { record(5); }`;
    const body = nested ? `try { ${inner} } finally { record(7); }` : inner;
    const caught = `try { ${body} } catch (error) { record(6); }`;
    const declaration = task ? "async function" : generator ? "function*" : "function";
    const type = task ? "Task<int32>" : generator ? "Sequence<int32>" : "int32";
    const invoke = generator
        ? "for (const item of work(true)) record(item);"
        : `const value = ${task ? "await " : ""}work(true); record(value);`;
    const source = `${base(sequences)}
${declaration} work(go: owned<boolean>): ${type} {
    const outer = new Hook(1, false);
    ${generator ? "yield 4;" : ""}
    ${jump === "return" ? caught : `for (let i: int32 = 0; i < 1; i += 1) { ${caught} }`}
    ${generator ? "" : "return 8;"}
}
export ${task ? "async " : ""}function run(): ${task ? "Task<int32>" : "int32"} {
    ${invoke}
    return trace();
}`;
    const order = [...(generator ? [4] : []), 2, 5, ...(nested ? [7] : []), 6, 1, ...(generator ? [] : [8])];
    return {
        name: [mode, jump, nested].join("-"),
        source,
        boundary: true,
        calls: [{ call: "run", gives: hash(order.map(id => ({ id }))) }],
    };
}

test("failed cleanup through finally stops before the owner outside the catch", async () => {
    const cases = [];
    for (const nested of [false, true]) {
        for (const mode of ["sync", "task", "generator"]) {
            for (const jump of ["return", "break", "continue"]) {
                if (mode !== "generator" || jump !== "return") {
                    cases.push(resumed(jump, nested, mode));
                }
            }
        }
    }
    await runSet(engine(), cases, { runAll });
});

for (const [name, fixture] of [
    ["sequence", sequences],
    ["task", tasks],
]) {
    test("generic and written forms with and without guards " + name, async context => {
        context.diagnostic(
            JSON.stringify(
                await compareForms(
                    engine(),
                    full ? 37 : 19,
                    { runAll: runForms },
                    fixture === tasks ? taskForms : undefined,
                ),
            ),
        );
    });
    test("nested releases and last failure " + name, async context => {
        context.diagnostic(JSON.stringify(await compareReleases(engine(), full ? 80 : 12, { runAll }, fixture)));
    });
    test("release trees " + name, async context => {
        context.diagnostic(JSON.stringify(await compareTrees(engine(), full ? 24 : 2, { runAll }, fixture)));
    });
    test("release chains " + name, async context => {
        const selected = chains.filter(
            ({ name, outside }) =>
                full || name === "next" || (outside && ["shared", "cell", "view", "call"].includes(name)),
        );
        const links = process.env.TSONIC_RUST_CASE_MIRI ? 200 : null;
        context.diagnostic(JSON.stringify(await compareChains(engine(), selected, { runAll }, fixture, links)));
    });
}
for (const [name, compare] of [
    ["constants", compareConstants],
    ["unions", compareUnions],
]) {
    test("generated " + name, async context =>
        context.diagnostic(
            JSON.stringify(await compare(engine(), { runAll: compare === compareUnions ? runUnions : runAll })),
        ),
    );
}
for (const thread of [false, true]) {
    test("holder combinations, thread = " + thread, async context => {
        context.diagnostic(JSON.stringify(await compareCombinations(engine(), thread, { runAll })));
    });
}

test("closing a stored task distinguishes execution, unread value and pending close errors", async context => {
    context.diagnostic(JSON.stringify(await compareStoredTasks(engine(), { runAll })));
});

test("clear ends every immediate task before the handler observes the error", async context => {
    context.diagnostic(JSON.stringify(await compareImmediateClear(engine(), { runAll })));
});

test("close a suspended task, joined child and both kinds of sequence", async () => {
    const rows = [
        [
            "task",
            `import { later } from "./turn";
async function two(): Task<int32> { await later(); await later(); return 1; }
export async function run(): Task<string> { { const t = two(); await later(); } return "ok"; }`,
        ],
        [
            "joined",
            `import { later } from "./turn";
async function child(): Task<int32> { await later(); await later(); return 1; }
async function parent(): Task<int32> { return await child(); }
export async function run(): Task<string> { { const t = parent(); await later(); } return "ok"; }`,
        ],
        [
            "sequence",
            `function* values(): Sequence<int32> {
    let a: int32[] = [1, 2]; try { yield a[0]; yield a[1]; } finally { a.clear(); }
}
export function run(): string { for (const n of values()) { if (n === 1) break; } return "ok"; }`,
        ],
        [
            "async sequence",
            `import { later } from "./turn";
async function* values(): AsyncSequence<int32> {
    let a: int32[] = [1, 2]; try { await later(); yield a[0]; yield a[1]; } finally { a.clear(); }
}
export async function run(): Task<string> {
    for await (const n of values()) { if (n === 1) break; } return "ok";
}`,
        ],
    ];
    await runSet(
        engine(),
        rows.map(([name, source]) => ({
            name,
            source,
            turn: true,
            calls: [{ call: "run", gives: "ok" }],
        })),
        { runAll },
    );
});

test("selected moves, switch tags and cleanup destinations survive nested control", async () => {
    const mark = `import { record, notes } from "./boundary";
class Mark {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Mark>): void { record(this.id); }
}`;
    const trace = (name, source, gives) => ({ name, source, boundary: true, calls: [{ call: "run", gives }] });
    const rows = [
        trace(
            "move into an optional arm",
            `${mark}
function consume(on: boolean, b: owned<Mark>): void {
    if (on) {
        const item: Mark | null = move(b);
        if (item !== null) record(item.id + 10);
    }
    record(4);
}
export function run(): int32[] {
    consume(true, new Mark(1));
    consume(false, new Mark(2));
    return notes();
}`,
            [11, 1, 4, 4, 2],
        ),
        trace(
            "stored tag across narrowing",
            `import { record, notes } from "./boundary";
function select(x: int32 | string | null): int32 {
    switch (x) {
        case null: return 0;
        case is<string>: return 1;
        case 5: return 2;
        default: return x;
    }
}
export function run(): int32[] {
    record(select(null)); record(select("a")); record(select(5)); record(select(8));
    return notes();
}`,
            [0, 1, 2, 8],
        ),
        trace(
            "inner work keeps the outer return",
            `${mark}
function choose(on: boolean): int32 {
    try {
        try { if (on) return 1; return 2; }
        finally { const m = new Mark(4); record(m.id + 1); }
    } finally { record(7); }
}
export function run(): int32[] { record(choose(true)); record(choose(false)); return notes(); }`,
            [5, 4, 7, 1, 5, 4, 7, 2],
        ),
        trace(
            "failed request ends its scope",
            `${mark}
function* items(): Sequence<int32> { yield 1; throw new Error("request"); }
export function run(): int32[] {
    try {
        const m = new Mark(2);
        for (const i of items()) record(i);
        record(m.id + 10);
    } catch { record(3); }
    return notes();
}`,
            [1, 2, 3],
        ),
        trace(
            "failure after leaving catch",
            `import { record, notes, started } from "./boundary";
function* items(): Sequence<int32> { try { yield 1; } finally { throw new Error("close"); } }
function leave(): void {
    try {
        const owner = started(items());
        try { return; } catch { record(9); }
    } finally { record(2); }
}
export function run(): int32[] { try { leave(); } catch { record(3); } return notes(); }`,
            [2, 3],
        ),
    ];
    await runSet(engine(), rows, { runAll });
});

test("a constructor preserves whole and separate fields through a branch and a loop", async () => {
    const type = body => `class C {
    n: int32;
    constructor(b: boolean) { ${body} }
    bump(this: mut<C>): void { this.n += 1; }
}
export function run(): int32 {
    const a = new C(true);
    const b = new C(false);
    return a.n + b.n;
}`;
    const rows = [
        ["conditional completion", "if (b) { this.n = 1; this.bump(); } this.n = 2;", 4],
        ["loop completion", "let i: int32 = 0; while (b && i < 2) { this.n = i; this.bump(); i += 1; } this.n = 3;", 6],
        ["two first writes", "if (b) { this.n = 2; } else { this.n = 3; }", 5],
    ];
    await runSet(
        engine(),
        rows.map(([name, body, gives]) => ({ name, source: type(body), calls: [{ call: "run", gives }] })),
        { runAll },
    );
});

test("a caller can mutate a prefix input before awaiting a successful or failed task", async () => {
    await runSet(
        engine(),
        [
            {
                name: "prefix index check",
                turn: true,
                source: `import { later } from "./turn";
async function read(xs: int32[], index: uint32): Task<int32> {
    const saved = xs[index];
    await later();
    return saved;
}
export async function run(index: uint32): Task<int32> {
    let xs: int32[] = [7];
    const pending = read(xs, index);
    xs[0] = 9;
    try { return (await move(pending)) * 10 + xs[0]; }
    catch { return xs[0]; }
}`,
                calls: [
                    { call: "run", with: [0], gives: 79 },
                    { call: "run", with: [1], gives: 9 },
                ],
            },
        ],
        { runAll },
    );
});

test("a prefix crosses whole control statements and calls an independent child before its wait", async () => {
    await runSet(
        engine(),
        [
            {
                name: "prefix decision, loop, protected region and child",
                turn: true,
                source: `import { later } from "./turn";
async function child(xs: int32[]): Task<int32> {
    const n = xs[0];
    await later();
    return n;
}
async function parent(xs: int32[]): Task<int32> {
    if (xs[0] < 0) return 0;
    let total: int32 = 0;
    for (let i = 0; i < 3; i += 1) { total += xs[0]; }
    try { total += xs[0]; } finally { total += xs[1]; }
    const selected = xs[1] > 0 && total > 0;
    const ownedList: int32[] = [selected ? total : 1];
    return await child(ownedList);
}
export async function run(n: int32): Task<int32> {
    let xs: int32[] = [n, 1];
    const pending = parent(xs);
    xs[0] = 7;
    return (await move(pending)) * 10 + xs[0];
}`,
                calls: [
                    { call: "run", with: [-1], gives: 7 },
                    { call: "run", with: [2], gives: 97 },
                ],
            },
        ],
        { runAll },
    );
});

test("a boxed interface and its read parameter preserve a loan stored by the implementor", async () => {
    const declarations = `class Row {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
interface Shape { size(): int32; }
class Square implements Shape {
    row: borrow<Row, row>;
    constructor(row: Row) { this.row = row; }
    size(): int32 { return this.row.n; }
}
function size(shape: Shape): int32 { return shape.size(); }`;
    await runSet(
        engine(),
        [
            {
                name: "local borrowed object",
                source: `${declarations}
export function run(): int32 {
    const row = new Row(4);
    const value: Shape = new Square(row);
    return size(value);
}`,
                calls: [{ call: "run", gives: 4 }],
            },
            {
                name: "result containing a borrowed object",
                source: `${declarations}
class Plain implements Shape {
    constructor() {}
    size(): int32 { return 2; }
}
function make(plain: boolean, row: Row): Shape {
    if (plain) return new Plain();
    return new Square(row);
}
export function run(plain: boolean): int32 {
    const row = new Row(4);
    const value = make(plain, row);
    return size(value);
}`,
                calls: [
                    { call: "run", with: [true], gives: 2 },
                    { call: "run", with: [false], gives: 4 },
                ],
            },
        ],
        { runAll },
    );
});

test("nested finalizer paths preserve releases and errors", async context => {
    const { compareFinalizers } = await shared("generated/finalizers.mjs");
    context.diagnostic(JSON.stringify(await compareFinalizers(engine(), { runAll }, true)));
});

test("strict operand order survives nested saves and every failing prefix", async context => {
    const { compareOperandOrder } = await shared("generated/operand-order.mjs");
    context.diagnostic(JSON.stringify(await compareOperandOrder(engine(), { runAll })));
});
