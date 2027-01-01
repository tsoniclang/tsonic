import assert from "node:assert/strict";
import test from "node:test";
import { emittedCases, localCases, projectsOf, signatureOutcome } from "../../support/emission.mjs";
import { engine as compiler, runAll } from "../../support/adapter.mjs";
import { immediate } from "../../support/immediate.mjs";
import { refusedByMojo } from "../../support/join.mjs";
import { refusedSignatures, signatures } from "../../support/signatures.mjs";

// The cases and their runner belong to the repository of the shared compiler.
const load = name => import(new URL("../test/cases/" + name, import.meta.resolve("@tsonic/host/build")));
const { calledCases, part, runCalls } = await load("runner.mjs");
const { checkForms } = await load("evidence/check.mjs");

test("the output of every shared case gives the results of its calls", async context => {
    const every = await calledCases();
    const warnings = new Map([
        // The source overwrites both initial functions before calling the replacements.
        [
            "records/part-calls:an-assignment",
            [
                "app/entry.mojo:6:89: warning: assignment to 'a' was never used; assign to '_' instead?",
                "app/entry.mojo:7:89: warning: assignment to 'b' was never used; assign to '_' instead?",
            ],
        ],
        ["modules/attributes/places:stacked-generic", ["app/entry.mojo:4:12: warning: Try double"]],
        [
            "modules/attributes/places:members-and-constructor",
            [
                "app/entry.mojo:23:14: warning: Use Counter",
                "app/entry.mojo:23:20: warning: Use Counter",
                "app/entry.mojo:23:23: warning: use create",
                "app/entry.mojo:24:15: warning: read",
            ],
        ],
    ]);
    for (const name of warnings.keys()) {
        assert.ok(
            every.some(row => row.name === name),
            name,
        );
    }
    const cases = part(every);
    const { ran, wrong } = await runCalls(compiler(), cases, { runAll: rows => runAll(rows, warnings) });
    context.diagnostic(ran + " cases ran");
    assert.equal(wrong.length, 0, wrong.map(text => JSON.stringify(text) + ",").join("\n"));
    assert.equal(ran, cases.length);
    context.diagnostic(checkForms(every));
});

test("tasks and sequences end with their owners on Mojo", async context => {
    const cases = (await localCases()).filter(row => row.content.calls !== undefined);
    const { ran, wrong } = await runCalls(compiler(), cases, { runAll });
    context.diagnostic(ran + " cases ran");
    assert.equal(wrong.length, 0, wrong.join("\n"));
    assert.equal(ran, cases.length);
    assert.ok(ran > 0);
});

test("a completed task continues in the same turn in each release context", async () => {
    const cases = immediate([...(await calledCases()), ...(await localCases())]);
    const { ran, wrong } = await runCalls(compiler(), cases, { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

// Builds the outputs of all rows { name, projects }, and gives for each failure a line of text.
function refusals(rows) {
    const outputs = rows.flatMap(({ name, projects }) =>
        projects.map(({ files, manifest }) => ({ name, files, exports: manifest.exports })),
    );
    return {
        count: outputs.length,
        wrong: [...refusedByMojo(outputs)].map(([position, text]) => outputs[position].name + ": " + text),
    };
}

test("every accepted case with an entry has an output, and Mojo accepts those that nobody calls", async context => {
    const wrong = [],
        rows = [],
        counts = { emitted: 0, "without an entry": 0, "with links that stand in": 0 };
    for await (const { name, projects, hold, linked, failed } of emittedCases("", part)) {
        if (failed !== undefined) {
            wrong.push(name + ": " + failed);
            continue;
        }
        counts[projects.length === 0 ? "without an entry" : linked ? "with links that stand in" : "emitted"] += 1;
        if (!linked && hold.length > 0) {
            rows.push({ name, projects: hold });
        }
    }
    const built = refusals(rows);
    context.diagnostic(
        Object.entries(counts)
            .map(([name, count]) => count + " " + name)
            .join(", ") +
            ", " +
            built.count +
            " selections with uncalled entries built",
    );
    assert.equal([...wrong, ...built.wrong].length, 0, [...wrong, ...built.wrong].join("\n"));
    assert.ok(built.count > 0);
});

test("the native build covers a partly called library and an identical name on a second root", async () => {
    const first = { instance: "first", module: "common", logical: "entry.ts", path: "src/entry.ts" };
    const text = "export function main(): int32 { return 1; }";
    const { hold } = projectsOf({
        modules: [
            { ...first, text },
            { ...first, instance: "second", text },
        ],
        roots: [
            ["first", "common"],
            ["second", "common"],
        ],
        library: true,
        accepted: ["main", "main"],
        calls: [{ call: "main", gives: 1 }],
    });
    assert.deepEqual(
        hold.map(project => project.manifest.exports[0].module),
        ["tsonic_program.second.common"],
    );
    const mixed = projectsOf({
        source: text + "\nexport function other(): int32 { return 2; }",
        library: true,
        accepted: ["main", "other"],
        calls: [{ call: "main", gives: 1 }],
    });
    assert.deepEqual(mixed.hold, mixed.projects);
});

test("shared refuses every excluded signature at the slice that needs an owner", context => {
    assert.ok(refusedSignatures.length > 0);
    for (const { name, source, expected } of refusedSignatures) {
        const { refused } = signatureOutcome(source);
        assert.ok(expected.length > 0, name);
        assert.deepEqual(
            refused?.map(({ code, module, start, end }) => ({ code, module, start, end })),
            expected,
            name,
        );
    }
    context.diagnostic(refusedSignatures.length + " signatures refused");
});

test("Mojo accepts each kind of type in each place of a signature", context => {
    const { count, wrong } = refusals(
        signatures.map(({ name, source }) => ({ name, ...projectsOf({ source, library: true }) })),
    );
    context.diagnostic(count + " libraries built");
    assert.equal(wrong.length, 0, wrong.join("\n"));
});

// Every seed has a Bad hook. The task fixture preserves its original close and handover sites.
const closing = {
    start: 'async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }',
    close: "const t = start();",
    await: () => "",
};
// Compile the large generated programs in two batches. The comparison still
// sees all four forms of every function in their original order.
async function runForms(rows) {
    const half = Math.ceil(rows.length / 2);
    const first = await runAll(rows.slice(0, half));
    return first.concat(await runAll(rows.slice(half)));
}

for (const [kind, fixture] of [["sequence"], ["task", closing]]) {
    test(`four forms of each generic function agree and release all values (${kind})`, async context => {
        const { compareForms } = await load("generated/forms/programs.mjs");
        const size = process.env.TSONIC_FULL === "1" ? 37 : 8;
        const counts = await compareForms(compiler(), size, { runAll: runForms }, fixture);
        assert.equal(counts.programs, size * 4);
        assert.equal(counts.refused, 4);
        assert.equal(counts.calls, (size - 1) * 4);
        context.diagnostic(JSON.stringify(counts));
    });
}

// Repeat the same release comparisons with Mojo's immediate close of a suspended task.
const tasks = {
    modules: { turn: true },
    source: `import { later as none } from "./turn";
async function fail(id: owned<int32>): Task<void> { try { await none(); } finally { throw new Error(\`\${id}\`); } }
async function wait(id: owned<int32>, bad: owned<boolean>): Task<void> {
    try { await none(); } finally { record(id); if (bad) throw new Error(\`\${id}\`); }
}
class Wait { task: Task<void>; constructor(id: int32, bad: boolean) { this.task = wait(id, bad); } }`,
};

for (const [kind, fixture] of [["sequence"], ["task", tasks]]) {
    test(`nested values are released once and the last error arrives (${kind})`, async context => {
        const { compareReleases } = await load("generated/releases.mjs");
        const size = process.env.TSONIC_FULL === "1" ? 80 : 12;
        context.diagnostic(JSON.stringify(await compareReleases(compiler(), size, { runAll }, fixture)));
    });

    test(`long chains and random trees are released in order (${kind})`, async context => {
        const { chains, compareChains, compareTrees } = await load("generated/chains.mjs");
        const full = process.env.TSONIC_FULL === "1",
            engine = compiler();
        const sample = chains.filter(
            ({ name, outside }) => name === "next" || (outside && ["shared", "cell", "view", "call"].includes(name)),
        );
        context.diagnostic(JSON.stringify(await compareChains(engine, full ? chains : sample, { runAll }, fixture)));
        context.diagnostic(JSON.stringify(await compareTrees(engine, full ? 24 : 2, { runAll }, fixture)));
    });
}

test("choices of constants survive another call and a wait", async context => {
    const { compareConstants } = await load("generated/constants.mjs");
    context.diagnostic(JSON.stringify(await compareConstants(compiler(), { runAll })));
});

test("first and subsequent reads of an empty boundary leave no case allocations", async () => {
    const source = ['import { notes } from "./boundary";', "export function run(): int32[] { return notes(); }"];
    const calls = [{ call: "run", gives: [] }];
    const rows = ["first", "second"].map(name => ({
        name,
        content: { source, calls, boundary: true, library: true, accepted: true },
    }));
    const { ran, wrong } = await runCalls(compiler(), rows, { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, rows.length);
});

test("the case printer handles a list and a failing call with a planned result together", async () => {
    const source = `
        import { drop } from "lang:classes";
        class Owner { @drop end(this: mut<Owner>): void {} }
        export function numbers(): int32[] { return [12, 34]; }
        export function fail(): Owner { throw new Error("unavailable"); }
    `;
    const calls = [
        { call: "numbers", gives: [12, 34] },
        { call: "fail", throws: "unavailable" },
    ];
    const row = {
        name: "supported list and planned result",
        content: { source, calls, library: true, accepted: ["numbers", "fail"] },
    };
    const { ran, wrong } = await runCalls(compiler(), [row], { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

test("two early returns sharing a producer end execute its visible tail once", async () => {
    const source = [
        'import { record, notes } from "./boundary";',
        'import { drop } from "lang:classes";',
        'import { Sequence } from "lang:sequences";',
        "class Owner { @drop end(this: mut<Owner>): void { record(3); } }",
        "function* numbers(): Sequence<int32> { try { yield 1; } finally { record(2); } }",
        "function read(first: boolean): void {",
        "    const owner = new Owner();",
        "    for (const n of numbers()) {",
        "        if (first) { record(n); return; }",
        "        record(4); return;",
        "    }",
        "}",
        "export function run(): int32[] { read(true); read(false); return notes(); }",
    ];
    const calls = [{ call: "run", gives: [1, 2, 3, 4, 2, 3] }];
    const row = {
        name: "shared producer end",
        content: { source, calls, boundary: true, library: true, accepted: true },
    };
    const { ran, wrong } = await runCalls(compiler(), [row], { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

test("awaiting a completed task continues in this turn", async () => {
    const source = [
        'import { record, notes } from "./boundary";',
        "async function step(): Task<int32> { return 9; }",
        "async function body(): Task<void> { try { record(await step()); } finally { record(7); } }",
        "export function cancel(): void { const pending = body(); record(8); }",
        "export function events(): int32[] { return notes(); }",
    ];
    const calls = [{ call: "cancel" }, { call: "events", gives: [9, 7, 8] }];
    const row = { name: "completed task", content: { source, calls, boundary: true, library: true, accepted: true } };
    const { ran, wrong } = await runCalls(compiler(), [row], { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

test("an applied array extent is a number with no runtime call", () => {
    const source = [
        "function twice(n: uint32): uint32 { return n * 2; }",
        'import { comptime } from "lang:comptime";',
        "function make<N extends comptime<uint32>>(): void { const width = twice(N); new int32[width](); }",
        "export function run(): void { make<4>(); }",
    ];
    const { projects } = projectsOf({ source, library: true, accepted: ["run"] });
    const text = projects.flatMap(project => project.files.map(file => file.text)).join("\n");
    assert.match(text, /Array\[Int32, 8\]\(\)/);
    assert.doesNotMatch(text, /twice/);
});

test("a class constant supplies the array extent with no runtime call", () => {
    const source = [
        "function twice(n: uint32): uint32 { return n * 2; }",
        'import { comptime } from "lang:comptime";',
        "class Ring<N extends comptime<uint32>> {",
        "    static readonly size = twice(N);",
        "    make(): int32[Ring.size] { return new int32[Ring.size](); }",
        "}",
        "export function run(): int32[8] { return new Ring<4>().make(); }",
    ];
    const { projects } = projectsOf({ source, library: true, accepted: ["run"] });
    const code = projects.flatMap(project => project.files.map(file => file.text)).join("\n");
    assert.match(code, /Array\[Int32, 8\]\(\)/);
    assert.doesNotMatch(code, /twice|Ring\.size/);
});

test("two methods of one application read one array constant", () => {
    const source = [
        'import { comptime } from "lang:comptime";',
        "class Table<N extends comptime<uint32>> {",
        "    static readonly items: uint32[2] = [N, N + 1];",
        "    first(): uint32 { return Table.items[0]; }",
        "    last(): uint32 { return Table.items[1]; }",
        "}",
        "export function run(): uint32 { const r = new Table<4>(); return r.first() + r.last(); }",
    ];
    const { projects } = projectsOf({ source, library: true, accepted: ["run"] });
    const code = projects.flatMap(project => project.files.map(file => file.text)).join("\n");
    assert.equal(code.match(/\[4, 5\]/g)?.length, 1);
});

test("a branch inside nested loops resumes with both counters and the accumulated value", async () => {
    const source = [
        'import { later } from "./turn";',
        "export async function run(): Task<int32> {",
        "    let total: int32 = 0;",
        "    for (let outer: int32 = 0; outer < 3; outer += 1) {",
        "        for (let inner: int32 = 0; inner < 2; inner += 1) {",
        "            if (outer === inner) { await later(); total += outer + inner; }",
        "            else { await later(); total += 10; }",
        "        }",
        "    }",
        "    return total;",
        "}",
    ];
    const { projects } = projectsOf({ source, library: true, turn: true, accepted: ["run"] });
    const text = projects.flatMap(project => project.files.map(file => file.text)).join("\n");
    const frame = text.match(/^struct RunFrame\(Suspended\):\n(?:[ \t].*\n|\n)+/m)?.[0] ?? "";
    // The three counters live over a wait, and each is a plain field.
    const counters = [...frame.matchAll(/^    var (\w+): Int32$/gm)].map(match => match[1]);
    assert.deepEqual(counters.sort(), ["inner", "outer", "total"]);
    const waits = [...frame.matchAll(/\.attach\(self\.base\.head, (\d+), [^\n]*return stepwaits/g)].map(
        match => match[1],
    );
    assert.deepEqual(waits, ["1", "2"]);
    assert.match(frame, /if self\.base\.head\.state == 1 or \w+:/);
    const calls = [{ call: "run", gives: 42 }];
    const row = { name: "nested loops", content: { source, calls, turn: true, library: true, accepted: ["run"] } };
    const { ran, wrong } = await runCalls(compiler(), [row], { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

test("a spare element keeps the address computed before the next argument", async () => {
    const source = [
        'function read(s: string, n: uint32): uint32 { const k: uint32 = s === "a" ? 1 : 4; return k + n; }',
        "function shift(i: mut<uint32>): uint32 { i += 1; return i; }",
        "function index(i: uint32): uint32 { return i; }",
        "export function run(xs: string[], i: uint32): uint32 {",
        "    let j: uint32 = i;",
        "    return read(xs[index(j)], shift(j));",
        "}",
    ].join("\n");
    const { projects } = projectsOf({ source, accepted: ["run"], library: true });
    const text = projects[0].files.find(file => file.path.endsWith("/entry.mojo")).text;
    // The index is taken and checked before shift changes j. No call changes the list, so the element is read at the call.
    assert.match(
        text,
        /var (\w+): UInt32 = index\(j\)\s[\s\S]*checkindex\(\1, [^\n]*\)\s+return read\(xs\[\1\], shift\(j\)\)/,
    );
    assert.equal(text.match(/\bindex\(j\)/g)?.length, 1);
    assert.equal(text.match(/\bshift\(j\)/g)?.length, 1);
    assert.doesNotMatch(text, /var \w+: String =/);
    const calls = [{ call: "run", with: [["a", "long"], 0], gives: 2 }];
    const row = { name: "saved selector", content: { source, calls, library: true, accepted: ["run"] } };
    const { ran, wrong } = await runCalls(compiler(), [row], { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

test("a handler can move its error into a waiting call before suspension", async () => {
    const source = [
        'import { later } from "./turn";',
        "async function report(error: owned<Error>): Task<string> { await later(); return error.message; }",
        "export async function run(other: boolean): Task<string> {",
        '    try { throw new Error("caught"); } catch (error) {',
        '        if (other) return await report(new Error("other"));',
        "        return await report(move(error));",
        "    }",
        "}",
    ];
    const { projects } = projectsOf({ source, library: true, turn: true, accepted: ["run"] });
    const text = projects.flatMap(project => project.files.map(file => file.text)).join("\n");
    assert.match(text, /var \w+: Keep\[Failure\] = Keep\[Failure\]\(\)/);
    const calls = [
        { call: "run", with: [false], gives: "caught" },
        { call: "run", with: [true], gives: "other" },
    ];
    const row = { name: "error before wait", content: { source, calls, turn: true, library: true, accepted: ["run"] } };
    const { ran, wrong } = await runCalls(compiler(), [row], { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

test("consecutive short-circuit waits share each condition with its following branch", async () => {
    const source = [
        'import { later } from "./turn";',
        "async function number(x: int32): Task<int32> { await later(); return x; }",
        "export async function run(stop: boolean): Task<int32> {",
        "    if (stop || (await number(1)) !== 1) return 1;",
        "    if (stop || (await number(2)) !== 2) return 2;",
        "    return 3;",
        "}",
    ];
    const calls = [
        { call: "run", with: [true], gives: 1 },
        { call: "run", with: [false], gives: 3 },
    ];
    const row = { name: "two conditions", content: { source, calls, turn: true, library: true, accepted: ["run"] } };
    const { ran, wrong } = await runCalls(compiler(), [row], { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

test("strict operands keep source order through every failing prefix", async context => {
    const { compareOperandOrder } = await load("generated/operand-order.mjs");
    context.diagnostic(JSON.stringify(await compareOperandOrder(compiler(), { runAll })));
});

test("nested finalizer paths preserve releases and errors", async context => {
    const { compareFinalizers } = await load("generated/finalizers.mjs");
    context.diagnostic(JSON.stringify(await compareFinalizers(compiler(), { runAll }, true)));
});

test("sequence close bypasses enclosing handlers and preserves handlers inside cleanup", async () => {
    const source = [
        'import { Sequence } from "lang:sequences";',
        "function* items(local: owned<boolean>): Sequence<int32> {",
        "    try {",
        "        try { yield 1; } finally {",
        '            try { throw new Error("inner"); } catch {',
        '                if (!local) throw new Error("outer");',
        "            }",
        "        }",
        "    } catch { return; }",
        "}",
        "export function run(local: boolean, stop: boolean): int32 {",
        "    let sum: int32 = 0;",
        "    try {",
        "        for (const item of items(local)) { sum += item; if (stop) break; }",
        '    } catch (error) { return error.message === "outer" ? 2 : 3; }',
        "    return sum;",
        "}",
    ];
    const calls = [
        { call: "run", with: [true, true], gives: 1 },
        { call: "run", with: [false, true], gives: 2 },
        { call: "run", with: [false, false], gives: 1 },
    ];
    const row = { name: "sequence close handler scope", content: { source, calls, library: true, accepted: ["run"] } };
    const { ran, wrong } = await runCalls(compiler(), [row], { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});

test("generic frame arms keep their identity through lists, loans, moves and widening", async () => {
    const source = `
        class Subject { n: int32; constructor() { this.n = 1; } }
        class State { n: int32; constructor() { this.n = 2; } }
        class Region { n: int32; constructor() { this.n = 3; } }
        class Support { n: int32; constructor() { this.n = 4; } }
        class ScopeFrame { scope: int32; constructor() { this.scope = 5; } }
        class GuardFrame<K, V> {
            key: origins<K, key>;
            state: origins<V, state>;
            guard: int32;
            constructor(key: owned<K>, state: owned<V>, guard: int32) {
                this.key = move(key);
                this.state = move(state);
                this.guard = guard;
            }
        }
        class LoopFrame<K, V> {
            key: origins<K, key>;
            state: origins<V, state>;
            loop: int32;
            constructor(key: owned<K>, state: owned<V>, loop: int32) {
                this.key = move(key);
                this.state = move(state);
                this.loop = loop;
            }
        }
        type Frame<K, V> = ScopeFrame | GuardFrame<K, V> | LoopFrame<K, V>;
        type Wide<K, V> = Frame<K, V> | int32;
        function read<K, V>(frame: Frame<K, V>): int32 {
            if (is<GuardFrame<K, V>>(frame)) return frame.guard;
            if (is<ScopeFrame>(frame)) return frame.scope * 10;
            return frame.loop * 100;
        }
        function widen<K, V>(frame: owned<Frame<K, V>>): origins<Wide<K, V>, frame> {
            return move(frame);
        }
        function take<K, V>(frame: owned<Wide<K, V>>): int32 {
            if (is<int32>(frame)) return frame;
            if (is<LoopFrame<K, V>>(frame)) return frame.loop * 100;
            if (is<ScopeFrame>(frame)) return frame.scope * 10;
            return frame.guard;
        }
        function exercise<K, V>(guard: owned<GuardFrame<K, V>>, loop: owned<LoopFrame<K, V>>): int32 {
            let frames: Frame<K, V>[] = [];
            frames.push(move(guard));
            frames.push(new ScopeFrame());
            frames.push(move(loop));
            let score: int32 = 0;
            for (const frame of frames) score += read<K, V>(frame);
            score += take<K, V>(widen<K, V>(frames.remove(0)));
            score += take<K, V>(widen<K, V>(frames.remove(0)));
            score += take<K, V>(widen<K, V>(frames.remove(0)));
            return score + take<K, V>(9);
        }
        class Tag<T> {
            item: origins<T, item>;
            constructor(item: owned<T>) { this.item = move(item); }
        }
        type Pair<T> = Tag<T> | Tag<boolean>;
        function sameHead<T>(pair: Pair<T>): int32 {
            if (is<Tag<boolean>>(pair)) return pair.item ? 11 : 13;
            return 17;
        }
        export function run(): int32 {
            return exercise<Subject, State>(
                new GuardFrame<Subject, State>(new Subject(), new State(), 1),
                new LoopFrame<Subject, State>(new Subject(), new State(), 2)
            ) + exercise<Region, Support>(
                new GuardFrame<Region, Support>(new Region(), new Support(), 3),
                new LoopFrame<Region, Support>(new Region(), new Support(), 4)
            ) + sameHead<int32>(new Tag<int32>(1)) + sameHead<uint32>(new Tag<boolean>(true));
        }
    `;
    const calls = [{ call: "run", with: [], gives: 2 * (251 + 453) + 18 + 17 + 11 }];
    const content = { source, calls, library: true, accepted: ["run"] };
    const { projects } = projectsOf(content);
    const code = projects[0].files.map(file => file.text).join("\n");
    for (const name of ["Frame", "Wide"]) {
        assert.equal(code.match(new RegExp("^struct " + name + "\\[K: .*, V: ", "gm"))?.length, 1);
        assert.equal(code.match(new RegExp("^struct " + name + "Read\\[K: .*, V: ", "gm"))?.length, 1);
    }
    assert.match(code, /Optional\[GuardFrame\[Self\.K, Self\.V\]\]/);
    assert.match(code, /Frame\[Subject, State\]/);
    assert.match(code, /Frame\[Region, Support\]/);
    assert.doesNotMatch(code, /OrMore/);
    const { ran, wrong } = await runCalls(compiler(), [{ name: "generic frames", content }], { runAll });
    assert.deepEqual(wrong, []);
    assert.equal(ran, 1);
});
