import assert from "node:assert/strict";
import test from "node:test";
import * as api from "@tsonic/mojo";
import { linkBoundary } from "../support/boundary.mjs";
import { engine, runAll } from "../support/adapter.mjs";
import { buildMojo, join, limited, scratch, memoryCheck, threadCheck } from "../support/build.mjs";
import { runInstalledCases } from "./installed/programs.mjs";
import { buildInstalled, emitInstalled, fixture, generated, installed } from "../command/installed.mjs";
import { compileFolder, write } from "../support/program.mjs";

const fromHost = path => import(new URL("../test/" + path + ".mjs", import.meta.resolve("@tsonic/host/build")));
const { combinations, compareCombinations, compareImmediateClear, compareStoredTasks } =
    await fromHost("cases/generated/combinations");
const { runSet } = await fromHost("cases/generated/run");

const { build, outcomeOf } = await fromHost("cases/current");
const { limits, projectOf } = await fromHost("cases/read");

function dequeProgram(text) {
    const facts = { fails: false, thread: "any", requires: "nothing", inputs: [] };
    const receiver = { escapes: "no", writes: ["contents", "none"] };
    const item = {
        id: "boundary#Deque",
        name: "Deque",
        text: "export declare class Deque<T>",
        facts: { category: "owner", release: "platform", types: [{ takes: "any" }] },
        members: [
            { id: "boundary#Deque.items", text: "private items: T[];", facts: {} },
            { id: "boundary#Deque.constructor", text: "constructor();", facts },
            {
                id: "boundary#Deque.push",
                text: "push(this: mut<Deque<T>>, item: owned<T>): void;",
                facts: { ...facts, inputs: [{ keeps: true }], receiver },
            },
            {
                id: "boundary#Deque.pop",
                text: "pop(this: mut<Deque<T>>): T | null;",
                facts: { ...facts, receiver: { ...receiver, escapes: "result" } },
            },
        ],
    };
    const checked = api.checkSource(
        build(
            api,
            projectOf({
                ambient: { app: ["lang:all"], native: ["lang:all"] },
                modules: [
                    {
                        instance: "app",
                        module: "entry",
                        logical: "entry.ts",
                        path: "entry.ts",
                        text,
                        bytes: Buffer.from(text),
                    },
                ],
                roots: [["app", "entry"]],
                library: true,
                libraries: [{ instance: "native", module: "boundary", native: "Deque", content: "1", items: [item] }],
                maps: [["app", "boundary", ["native", "boundary"]]],
                limits,
            }),
        ),
    );
    const program = checked.assembly;
    assert.ok(program, JSON.stringify(outcomeOf(api, checked)));
    const options = api.createOptions();
    api.selectEntry(
        options,
        api.programEntries(program.program).findIndex(row => row.name === "run"),
    );
    linkBoundary(program.program, options);
    return api.emitMojo(program, options);
}

for (const [name, source] of [
    [
        "a retained hook after pop",
        `import { drop } from "lang:classes";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { this.id = 0; }
}
export function run(): int32 {
    let d = new Deque<Item>();
    d.push(new Item(1));
    d.push(new Item(2));
    const item = d.pop();
    return item === null ? 0 : item.id;
}`,
    ],
    [
        "a sequence whose owned input can fail on close",
        `import { Sequence } from "lang:sequences";
function* keep(task: owned<Task<void>>): Sequence<int32> {
    try { yield 1; } finally { throw new Error("closed"); }
}
export function run(task: owned<Task<void>>): void {
    let d = new Deque<Sequence<int32>>();
    d.push(keep(move(task)));
}`,
    ],
]) {
    test("a native deque cannot end " + name, () => {
        const text = 'import { Deque } from "boundary";\n' + source;
        const { project, diagnostic } = dequeProgram(text);
        assert.equal(project, null);
        assert.equal(diagnostic?.code, "MOJO_LINK", diagnostic?.message);
        assert.match(diagnostic.message, /Deque cannot hold .* with a planned release/);
        assert.equal(diagnostic.site.source, "entry");
        assert.equal(diagnostic.site.start, text.indexOf("new Deque"));
    });
}

test("a step local is visible on both sides of a resume group", async () => {
    const cases = [
        {
            name: "a branch returns before a wait",
            source: `async function make(): Task<int32> { return 9; }
export async function run(early: boolean): Task<int32> {
    if (early) return 2;
    return await make();
}`,
            calls: [
                { call: "run", with: [true], gives: 2 },
                { call: "run", with: [false], gives: 9 },
            ],
        },
        {
            name: "a finally local belongs to every emitted exit",
            source: `class Guard {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
async function make(): Task<int32> { return 9; }
export async function run(early: boolean): Task<int32> {
    let result: int32 = 0;
    const task = make();
    try {
        result = await move(task);
    } finally {
        if (!early) {
            let g = new Guard(2);
            result += g.n;
        }
    }
    return result;
}`,
            calls: [
                { call: "run", with: [true], gives: 9 },
                { call: "run", with: [false], gives: 11 },
            ],
        },
    ];
    const { counts } = await runSet(engine(), cases, { runAll });
    assert.deepEqual(counts, { programs: 2, refused: 0, calls: 4 });
});

test("storage replacement through a mutable input frees the previous list", async () => {
    const cases = [
        {
            name: "append into a mutable input",
            source: `function grow(xs: mut<int32[]>): void { xs = [...xs, 9]; }
export function run(): int32 {
    let values: int32[] = [3, 7];
    grow(values);
    return values[0] + values[2];
}`,
            calls: [{ call: "run", gives: 12 }],
        },
    ];
    const { counts } = await runSet(engine(), cases, { runAll });
    assert.deepEqual(counts, { programs: 1, refused: 0, calls: 1 });
});

test("a retained field end consumes the previous entry before installing its replacement", async () => {
    const cases = [
        {
            name: "replace storage with a counted field",
            source: `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Entry {
    items: string[];
    flag: Arc<Atomic<boolean>>;
    constructor(text: string) {
        this.items = [text];
        this.flag = new Arc<Atomic<boolean>>(new Atomic<boolean>(false));
    }
}
class Holder {
    entry: Entry;
    constructor() { this.entry = new Entry("old"); }
    replace(this: mut<Holder>): void { this.entry = new Entry("new"); }
}
export function run(): string {
    let holder = new Holder();
    holder.replace();
    return holder.entry.items[0];
}`,
            calls: [{ call: "run", gives: "new" }],
        },
    ];
    await runInstalledCases(cases[0].name, cases);
});

test("a direct call reads the function only when it needs an environment", () => {
    const folder = scratch("direct");
    write(
        folder,
        "main.ts",
        `function twice(f: (n: int32) => int32): int32 { return f(f(1)); }
export function main(): void {
    const direct = (n: int32): int32 => n + 1;
    const step: int32 = 2;
    const captured = (n: int32): int32 => n + step;
    const indirect = (n: int32): int32 => n + 3;
    if (direct(40) !== 41 || captured(40) !== 42 || twice(indirect) !== 7) throw new Error("call");
}
`,
    );
    const output = compileFolder(folder);
    const text = output.files.find(file => file.path.endsWith("/main.mojo")).text;
    assert.doesNotMatch(text, /\bvar direct\b/);
    const program = buildMojo(join(output.folder, "start.mojo"), ["-I", output.folder]);
    const { code, errors } = limited(program, []);
    assert.equal(code, 0, errors);
});

test("a failed constructor releases each initialized field without a hook", async () => {
    const cases = [
        ["string", "name", "pair.data === name"],
        ["int32[]", "[divisor, 10]", "pair.data[0] === divisor"],
        ["Label", "new Label(name)", "pair.data.text === name"],
    ].map(([type, initial, check]) => ({
        name: "partial construction with " + type,
        source: `class Label {
    text: string;
    constructor(text: string) { this.text = text; }
}
class Pair {
    data: ${type};
    value: int32;
    constructor(name: string, divisor: int32) {
        this.data = ${initial};
        this.value = 10 / divisor;
    }
}
export function run(divisor: int32): int32 {
    let count: int32 = 0;
    for (let i: int32 = 0; i < 1024; i += 1) {
        const name = \`A constructor copies this long name into storage outside the string object \${i}\`;
        try {
            const pair = new Pair(name, divisor);
            if (${check}) count += pair.value;
        } catch (error) {
            if (error.message === "Division by zero") count += 1;
        }
    }
    return count;
}`,
        calls: [
            { call: "run", with: [0], gives: 1024 },
            { call: "run", with: [2], gives: 5120 },
        ],
    }));
    const { counts } = await runSet(engine(), cases, { runAll });
    assert.deepEqual(counts, { programs: 3, refused: 0, calls: 6 });
});

for (const thread of [false, true]) {
    test(thread ? "the six transfer boundaries" : "holders through control flow and suspension", async context => {
        const counts = await compareCombinations(engine(), thread, { runAll });
        context.diagnostic(JSON.stringify(counts));
    });
}

test("a moved fixed array keeps element order between the other list elements", async () => {
    const text = "a".repeat(256);
    const sample = {
        name: "fixed array spread in source order",
        source: `export function run(s: string): string[] {
    let xs: string[3] = [s + "3", s + "1", s + "2"];
    return ["before", ...move(xs), "after"];
}`,
        calls: [{ call: "run", with: [text], gives: ["before", text + "3", text + "1", text + "2", "after"] }],
    };
    const { counts } = await runSet(engine(), [sample], { runAll });
    assert.deepEqual(counts, { programs: 1, refused: 0, calls: 1 });
});

test("unpacking ends long strings in an unclaimed tail and fixed array gaps", async () => {
    const text = "a".repeat(256);
    const cases = ["string[]", "string[4]"].map(type => ({
        name: "unclaimed " + type,
        source: `export function run(s: string): string {
    let xs: ${type} = [s + "a", s + "b", s + "c", s + "d"];
    const [first, , third] = move(xs);
    return first + third;
}`,
        calls: [{ call: "run", with: [text], gives: text + "a" + text + "c" }],
    }));
    const { counts } = await runSet(engine(), cases, { runAll });
    assert.deepEqual(counts, { programs: 2, refused: 0, calls: 2 });
});

test("clearing pending tasks detaches once and propagates the last failed end", async () => {
    const counts = await compareImmediateClear(engine(), { runAll });
    assert.deepEqual(counts, { programs: 1, refused: 0, calls: 1 });
});

test("closing a stored task reports only failure of the close or the unread result's end", async () => {
    const counts = await compareStoredTasks(engine(), { runAll });
    assert.deepEqual(counts, { programs: 3, refused: 0, calls: 3 });
});

test("leaving the scope closes a pending task before it creates the holder", async context => {
    const close = "export function cancel(): void { const pending = run(); note(7); }";
    const cases = combinations(false)
        .filter(row => row.name.endsWith(" / task"))
        .map(row => ({
            ...row,
            source: row.source + "\n" + close,
            calls: [{ call: "events", gives: [] }, { call: "cancel" }, { call: "events", gives: [7] }],
        }));
    const { counts } = await runSet(engine(), cases, { runAll });
    assert.deepEqual(counts, { programs: 6, refused: 0, calls: 18 });
    context.diagnostic(JSON.stringify(counts));
});

const output = {
    // The units digit counts the releases of the worker's token.
    holders: "41\n51\n61\n71\n81\n91\n",
    transfer:
        "released ticket with a heap-backed name 12\nreceived ticket with a heap-backed name 37\nreleased ticket with a heap-backed name 37\ndone on worker\n",
};

const thread = threadCheck();
for (const [name, expected] of Object.entries(output)) {
    test(name + " on another thread", async context => {
        const blocks = join(scratch(name + "-worker"), "blocks.o");
        assert.equal(limited("cc", ["-O2", "-c", "test/support/blocks.c", "-o", blocks]).code, 0);
        for (const options of [["-O0"], ["-O3", "-Xlinker", blocks], memoryCheck(), thread]) {
            await context.test(options[0] === "-O3" ? "-O3" : (options.name ?? options.join(" ")), async () => {
                const app = await installed(name, fixture(name), options);
                const counted = options[0] === "-O3";
                const { code, out, errors } = limited(
                    app,
                    [],
                    counted ? { env: { ...process.env, TSONIC_BLOCKS: "1" } } : {},
                    options,
                );
                assert.equal(code, 0, errors);
                assert.equal(out, expected);
                assert.equal(errors, counted ? "blocks 0\n" : "");
            });
        }
    });
}

test("loans of cells keep one address in fields and indirect calls", async () => {
    const source = `import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
class Counter {
    n: Atomic<int32>;
    constructor() { this.n = new Atomic<int32>(4); }
}
class View {
    value: borrow<Counter, value>;
    constructor(value: Counter) { this.value = value; }
}
function add(a: Counter, b: Counter): int32 {
    a.n.store(a.n.load() + 1);
    return b.n.load();
}
function call(f: (a: Counter, b: Counter) => int32, v: View, b: Counter): int32 {
    return f(v.value, b);
}
function pair(a: Mutex<int32>, b: Mutex<int32>): void {
    let first = a.lock();
    first.value += 1;
    let second = b.lock();
    second.value += 2;
}
export function main(): void {
    const c = new Counter();
    const v = new View(c);
    if (add(c, c) !== 5 || call(add, v, c) !== 6 || c.n.load() !== 6) throw new Error("cell");
    const m = new Mutex<int32>(3);
    try { pair(m, m); } catch {
        let after = m.lock();
        if (after.value === 4) return;
    }
    throw new Error("gate");
}
`;
    const output = await emitInstalled("cell-inputs", { "main.ts": source });
    const text = generated(output);
    assert.match(text, /def add\(a: Pointer\[Counter, ImmUnsafeAnyOrigin\]/);
    for (const opt of ["-O0", "-O3"]) {
        const program = await buildInstalled(output, [opt]);
        const { code, errors } = limited(program, []);
        assert.equal(code, 0, errors);
    }
});

test("a call site keeps two consecutive results alive until the older one is taken", async () => {
    const cases = [
        {
            name: "a task remains ready into the next round",
            source: `async function one(n: int32): Task<int32> { return n; }
export async function run(count: int32): Task<int32> {
    let older = one(1);
    let total: int32 = 0;
    for (let i: int32 = 0; i < count; i += 1) {
        const next = one(i + 2);
        total = total * 10 + await move(older);
        older = move(next);
    }
    return total * 10 + await move(older);
}`,
            calls: [
                { call: "run", with: [0], gives: 1 },
                { call: "run", with: [4], gives: 12345 },
            ],
        },
    ];
    const { counts } = await runSet(engine(), cases, { runAll });
    assert.deepEqual(counts, { programs: 1, refused: 0, calls: 2 });
});

test("only the loop that calls an outer function input needs requests", async () => {
    const cases = [
        {
            name: "function input before and inside a visit",
            source: `import { Sequence } from "lang:sequences";
function* items(n: owned<int32>): Sequence<int32> { yield n; }
function fold(make: () => int32): int32 {
    let sum: int32 = 0;
    for (const item of items(make())) sum += item;
    for (const item of items(1)) sum += item + make();
    return sum;
}
export function run(value: int32): int32 { return fold((): int32 => value); }`,
            calls: [{ call: "run", with: [3], gives: 7 }],
        },
    ];
    // A function with no captured state carries no wildcard origin. Both loops can use visitors.
    cases.push({
        name: "function input without an environment",
        source: cases[0].source.replace("run(value: int32)", "run()").replace("=> value", "=> 3"),
        calls: [{ call: "run", gives: 7 }],
    });
    await runSet(engine(), cases, {
        runAll(rows) {
            for (const row of rows) {
                const entry = row.output.files.find(file => file.path.endsWith("/entry.mojo"));
                const visitors = entry.text.match(/def body_\d+\(.*\) raises Failure \{.*\} -> Bool:/g) ?? [];
                assert.equal(visitors.length, row.name === cases[0].name ? 1 : 2, row.name);
                assert.doesNotMatch(visitors[0], /imm make\b/);
            }
            return runAll(rows);
        },
    });
});

test("a passed sequence dispatches once and transfers each owned item through a relay", async () => {
    const cases = [
        {
            name: "selected producer with a delivered owner",
            source: `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Sequence } from "lang:sequences";
import { drop } from "lang:classes";
class Item {
    n: int32;
    ends: Arc<Atomic<int32>>;
    constructor(n: int32, ends: owned<Arc<Atomic<int32>>>) { this.n = n; this.ends = move(ends); }
    @drop end(this: mut<Item>): void { this.ends.value.store(this.ends.value.load() + 1); }
}
function* first(ends: owned<Arc<Atomic<int32>>>): Sequence<Item> {
    yield new Item(1, ends.clone());
    yield new Item(2, move(ends));
}
function* second(ends: owned<Arc<Atomic<int32>>>): Sequence<Item> {
    try { yield new Item(3, move(ends)); } finally { throw new Error("closed"); }
}
function* relay(xs: owned<Sequence<Item>>): Sequence<Item> { yield* move(xs); }
function read(xs: owned<Sequence<Item>>, stop: boolean): int32 {
    let sum: int32 = 0;
    try {
        for (const item of move(xs)) {
            sum += item.n;
            if (stop) break;
        }
    } catch (e) { if (e.message === "closed") sum += 10; }
    return sum;
}
export function run(other: boolean, stop: boolean): int32 {
    const ends = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    const xs = other ? second(ends.clone()) : first(ends.clone());
    const value = read(relay(move(xs)), stop);
    return value * 10 + ends.value.load();
}`,
            calls: [
                [false, false, 32],
                [false, true, 11],
                [true, false, 131],
                [true, true, 131],
            ].map(([other, stop, gives]) => ({ call: "run", with: [other, stop], gives })),
        },
    ];
    await runInstalledCases(cases[0].name, cases);
});

test("a recursive relay keeps the same consumer and closes every entered level", async () => {
    const cases = [
        {
            name: "recursive yield star",
            source: `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Sequence } from "lang:sequences";
function* down(from: owned<int32>, ends: owned<Arc<Atomic<int32>>>): Sequence<int32> {
    try {
        if (from > 1) yield* down(from - 1, ends.clone());
        yield from;
    } finally { ends.value.store(ends.value.load() + 1); }
}
export function run(stop: int32): int32 {
    const ends = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    let sum: int32 = 0;
    for (const item of down(1000, ends.clone())) {
        sum += item;
        if (item === stop) break;
    }
    return sum + ends.value.load();
}`,
            calls: [
                { call: "run", with: [500], gives: 126250 },
                { call: "run", with: [0], gives: 501500 },
            ],
        },
    ];
    await runInstalledCases(cases[0].name, cases);
});

test("a consumer separates a failed visit from close and resumes the checked exit", async () => {
    const cases = [
        {
            name: "producer end before a pending return or throw",
            source: `import { Sequence } from "lang:sequences";
function* items(fail: owned<boolean>): Sequence<int32> {
    try { yield 1; yield 2; } finally { if (fail) throw new Error("end"); }
}
export function run(fail: boolean, mode: int32): int32 {
    let sum: int32 = 0;
    try {
        for (const x of items(fail)) {
            try {
                if (mode === 1) break;
                if (mode === 2) return x;
                if (mode === 3) throw new Error("body");
                if (x === 1) continue;
                sum += x;
            } finally { sum += 10; }
        }
    } catch (e) { return sum + (e.message === "end" ? 100 : 200); }
    return sum;
}`,
            calls: [
                [22, 10, 1, 210],
                [122, 110, 110, 110],
            ].flatMap((answers, fail) => answers.map((gives, mode) => ({ call: "run", with: [!!fail, mode], gives }))),
        },
    ];
    const { counts } = await runSet(engine(), cases, { runAll });
    assert.deepEqual(counts, { programs: 1, refused: 0, calls: 8 });
});

test("a consuming entry forwards the stop bit and follows Yield.closed through finally", () => {
    const folder = scratch("producer");
    write(
        folder,
        "main.ts",
        `import { Sequence } from "lang:sequences";
function* down(from: owned<int32>): Sequence<int32> {
    try {
        if (from === 0) return;
        yield from;
        yield from + 1;
    } finally { if (from === 8) throw new Error("close"); }
}
export function run(from: int32): int32 {
    let sum: int32 = 0;
    for (const item of down(from)) sum = sum * 10 + item;
    return sum;
}
`,
    );
    const output = compileFolder(folder, { library: true });
    const file = output.files.find(file => file.path.endsWith("/main.mojo"));
    const module = file.path.replace(/\.mojo$/, "").replaceAll("/", ".");
    assert.match(file.text, /def down_run\[Visit: def\(NoneType, var Int32\) -> Bool\]/);
    write(
        output.folder,
        "use.mojo",
        `from ${module} import down, down_run
from tsonic_runtime.fault import Failure

def gather(start: Int32, stop: Int32) raises Failure -> Int32:
    var sum = Int32(0)
    def visit(current: NoneType, var item: Int32) {imm stop, mut} -> Bool:
        sum = sum * 10 + item
        return item != stop
    var stopped = False
    down_run(down(start).leave(), NoneType(), visit, stopped)
    return -sum if stopped else sum

def main():
    try:
        print(gather(0, 1), gather(2, 3), gather(2, 2), gather(2, 4))
        print(gather(8, 8))
    except fault:
        print(fault.text)
`,
    );
    const program = buildMojo(join(output.folder, "use.mojo"), ["-I", output.folder]);
    const { code, out, errors } = limited(program, []);
    assert.equal(code, 0, errors);
    assert.equal(out.trim(), "0 -23 -2 23\nclose");
});
