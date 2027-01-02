import { emitInstalled, generated, buildInstalled } from "../command/installed.mjs";
import { limited, memoryCheck } from "../support/build.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { runAll } from "../support/adapter.mjs";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

for (const captures of [false, true]) {
    test(`a stored callback without a loan gives no origin to its shared cell and records (captures ${captures})`, async () => {
        const source = `import { Arc } from "common:arc";

class Job {
    run: () => int32;
    constructor(run: owned<() => int32>) { this.run = move(run); }
}
class Queue {
    job: Arc<Job>;
    constructor(job: owned<Arc<Job>>) { this.job = move(job); }
}
function take(job: owned<Queue>): void {
    const observer = job.job.downgrade();
    const last = observer.upgrade();
    if (last === null || last.value.run() !== 41) throw new Error("callback");
}
export function main(): void {

    ${captures ? "const answer: int32 = 41;" : ""}
    const job = new Arc<Job>(new Job(${captures ? "move((): int32 => answer)" : "() => 41"}));
    const weak = job.downgrade();
    take(new Queue(move(job)));
    if (weak.upgrade() !== null) throw new Error("expired");
}
`;
        const output = await emitInstalled("arc-callback", { "main.ts": source });
        const code = generated(output) + generated(output, "tsonic_types");
        const arc = generated(output, "tsonic_program/tsonic/common/arc");
        assert.match(arc, /Allocation\[Counts\[AtomicCount\], (?:Self\.)?T\]\(/);
        assert.doesNotMatch(arc, /Allocation\[Counts\[AtomicCount\], Job\]\(/);
        assert.match(code, /var job: Arc\[Job\]$/m);
        assert.doesNotMatch(code, /struct (?:Arc|Job|Queue)\w*\[[^\n]*origin_r/);
        const result = limited(await buildInstalled(output, ["-O3"]), []);
        assert.equal(result.code, 0, result.errors);
        assert.equal(result.out, "");
    });
}

// An exported task must be driven to completion. The joined executor owns the
// frame table, including the turn that wakes the task and any finalizer.
function suspended(source, boundary) {
    return projectsOf({ source, boundary, turn: true, library: true, accepted: ["main"] }).projects[0];
}

async function runSuspended({ files, manifest }, name) {
    const output = { files, exports: manifest.exports };
    const [results] = await runAll([{ name, output, calls: [{ call: "main" }] }]);
    assert.deepEqual(results, [{}]);
}

async function runInstalled(output) {
    const { runBuilt } = await import("../support/command.mjs");
    const result = runBuilt(output.at, output.out, memoryCheck("--num-threads", "1"));
    assert.equal(result.code, 0, result.errors);
}

test("a suspended executor and a string map keep the exit at the call that hashes the key", async () => {
    const source = `
        import { Map } from "common:collections";
        async function pause(): Task<void> {}
        export async function main(): Task<void> {
            await pause();
            let values = new Map<string, int32 | null>();
            values.set("a", null);
            values.set("b", 0);
            if (!values.containsKey("a") || values.len() !== 2) throw new Error("map");
        }
    `;
    const output = await emitInstalled("hash-exit", { "main.ts": source }, undefined, ["lang:all"]);
    const rows = generated(output, "tsonic_program/tsonic/common/collections/rows");
    assert.match(rows, /^def last\w*\[.*step: def\(var Row\[/m);
    assert.doesNotMatch(
        rows,
        /^def (?:last|rest|clear|close)\w*.*Rows\[UInt64, (?:Frame|Subscription|Resume|Action)\]/m,
    );
    await runInstalled(output);
});

test("a failed row cancellation preserves the failure and ends the remaining rows in reverse order", async () => {
    const source = `
        import { delay } from "common:network/turns";
        import { Map } from "common:collections";
        import { drop } from "lang:classes";
        import { Arc } from "common:arc";
        import { Atomic } from "common:atomic";

        class Count {
            log: Arc<Atomic<int32>>;
            constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); }
            @drop end(this: mut<Count>): void { this.log.value.store(this.log.value.load() + 1); }
        }
        async function job(n: int32): Task<void> {
            try { await delay(30000); } finally { if (n === 2) throw new Error("second"); }
        }
        class Reject {
            work: Task<void>;
            log: Arc<Atomic<int32>>;
            n: int32;
            constructor(log: Arc<Atomic<int32>>, n: int32) { this.log = log.clone(); this.n = n; this.work = job(n); }
            @drop end(this: mut<Reject>): void {
                this.log.value.store(this.log.value.load() * 10 + this.n);
            }
        }
        function clear<T>(items: mut<Map<string, T>>): void { items.clear(); }
        export async function main(): Task<void> {
            const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
            let ok = new Map<string, Count>();
            ok.set("a", new Count(log));
            ok.set("b", new Count(log));
            clear<Count>(ok);
            if (ok.len() !== 0 || log.value.load() !== 2) throw new Error("count");
            log.value.store(0);
            let bad = new Map<string, Reject>();
            bad.set("x", new Reject(log, 1));
            bad.set("y", new Reject(log, 2));
            bad.set("z", new Reject(log, 3));
            let caught = false;
            try { clear<Reject>(bad); } catch (error) { caught = error.message === "second"; }
            if (log.value.load() !== 321) throw new Error("release order");
            if (!caught) throw new Error("uncaught");
        }
    `;
    const output = await emitInstalled("row-cancellation", { "main.ts": source }, undefined, ["lang:all"]);
    const rows = generated(output, "tsonic_program/tsonic/common/collections/rows");
    for (const name of ["last", "rest", "clear", "close"]) {
        const definitions = rows.split("\n").filter(line => line.startsWith("def " + name) && /\bRows\[/.test(line));
        assert.ok(definitions.length <= 2, definitions.join("\n"));
        assert.ok(
            definitions.some(line => line.includes("step: def(var Row[") && line.includes("Executor")),
            definitions.join("\n"),
        );
    }
    await runInstalled(output);
});

test("generic optional moves and planned pop homes survive a suspended main", async () => {
    const source = `
        import { drop } from "lang:classes";
        import { Arc } from "common:arc";
        import { Atomic } from "common:atomic";
        class Mark {
            log: Arc<Atomic<int32>>;
            constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); }
            @drop end(this: mut<Mark>): void { this.log.value.store(this.log.value.load() + 1); }
        }
        function keep<T>(x: owned<T | null>, other: owned<T>): origins<T, x | other> {
            return move(x) ?? move(other);
        }
        function drain<T>(items: owned<T[]>, stop: uint32): uint32 {
            let rest = move(items);
            let n: uint32 = 0;
            while (rest.len() !== 0) {
                const item = rest.pop();
                n += 1;
                if (n === stop) break;
            }
            return n;
        }
        async function pause(): Task<void> {}
        export async function main(): Task<void> {
            const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
            if (drain<Mark>([new Mark(log), new Mark(log), new Mark(log)], 2) !== 2) throw new Error("count");
            await pause();
            if (log.value.load() !== 3) throw new Error("ends");
            if (drain<int32>([1, 2], 9) !== 2) throw new Error("numbers");
            if (keep<int32>(3, 4) !== 3 || keep<string>(null, "x") !== "x") throw new Error("choice");
        }
    `;
    const output = await emitInstalled("optional-homes", { "main.ts": source }, undefined, ["lang:all"]);
    await runInstalled(output);
});

test("an owned interface behind Rc rejects a borrowed receiver and accepts an owner", async () => {
    const common = `
        import { Rc } from "common:rc";
        interface Sink { read(): int32; }
        class Box {
            n: int32;
            constructor(n: int32) { this.n = n; }
        }
        class Endpoint {
            readonly sink: origins<Sink, sink>;
            constructor(sink: owned<Sink>) { this.sink = move(sink); }
        }
        class Core {
            private readonly endpoint: Rc<Endpoint>;
            constructor(sink: owned<Sink>) { this.endpoint = new Rc<Endpoint>(new Endpoint(move(sink))); }
            read(): int32 { return this.endpoint.value.sink.read(); }
        }
        export function main(): void {
            const out = make();
            if (out.read() !== 7) throw new Error("sink");
        }
    `;
    const loan =
        common +
        `
        class Held implements Sink {
            readonly box: borrow<Box, box>;
            constructor(box: Box) { this.box = box; }
            read(): int32 { return this.box.n; }
        }
        function make(): Core {
            const box = new Box(7);
            return new Core(new Held(box));
        }
    `;
    await assert.rejects(emitInstalled("borrowed-sink", { "main.ts": loan }, undefined, ["lang:all"]), /ORIGIN02/);
    const owned =
        common +
        `
        class Held implements Sink {
            readonly box: Box;
            constructor(box: owned<Box>) { this.box = move(box); }
            read(): int32 { return this.box.n; }
        }
        class Output {
            readonly core: Core;
            constructor(n: int32) { this.core = new Core(new Held(new Box(n))); }
            read(): int32 { return this.core.read(); }
        }
        function wrap(yes: boolean): Output {
            if (yes) return new Output(7);
            return new Output(3);
        }
        function make(): Core {
            if (wrap(true).read() !== 7 || wrap(false).read() !== 3) throw new Error("wrapped");
            return new Core(new Held(new Box(7)));
        }
    `;
    const output = await emitInstalled("owned-sink", { "main.ts": owned }, undefined, ["lang:all"]);
    const code = generated(output);
    assert.match(code, /def make\(.*-> Core\[ImmStaticOrigin\]/);
    assert.match(code, /def wrap\(.*-> Output\[ImmStaticOrigin\]/);
    assert.doesNotMatch(code, /(?:Core|Output)\[ImmUnsafeAnyOrigin\]/);
    await runInstalled(output);
});

test("type function fields run the end of their actual storage", async () => {
    const source = `
        import { typefn } from "lang:comptime";
        import { drop } from "lang:classes";
        import { Arc } from "common:arc";
        import { Atomic } from "common:atomic";
        class Mark {
            log: Arc<Atomic<int32>>;
            constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); }
            @drop end(this: mut<Mark>): void { this.log.value.store(this.log.value.load() + 1); }
        }
        class One<T> {
            value: T;
            constructor(value: owned<T>) { this.value = move(value); }
        }
        class Many<T> {
            values: T[];
            constructor() { this.values = []; }
        }
        class Both<F extends typefn<1>, T> {
            first: origins<F<T>, first>;
            second: origins<F<int32>, second>;
            constructor(first: owned<F<T>>, second: owned<F<int32>>) {
                this.first = move(first);
                this.second = move(second);
            }
        }
        export function main(): void {
            const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
            {
                const a = new Both<One, Mark>(new One<Mark>(new Mark(log)), new One<int32>(5));
                if (a.second.value !== 5) throw new Error("one");
            }
            if (log.value.load() !== 1) throw new Error("first end");
            {
                let many = new Many<Mark>();
                many.values.push(new Mark(log));
                many.values.push(new Mark(log));
                const b = new Both<Many, Mark>(move(many), new Many<int32>());
                if (b.first.values.len() !== 2) throw new Error("many");
            }
            if (log.value.load() !== 3) throw new Error("second end");
        }
    `;
    const output = await emitInstalled("field-ends", { "main.ts": source }, undefined, ["lang:all"]);
    await runInstalled(output);
});

test("an enclosing key supplies a constructor and a method through an empty index", () => {
    const source = `
        class Index<K> {
            constructor(key: owned<K>) {}
            accepts(key: K): boolean { return true; }
        }
        class Order<K> {
            index: Index<K>;
            constructor(key: owned<K>) { this.index = new Index<K>(move(key)); }
            find(key: K): boolean { return this.index.accepts(key); }
        }
        export function main(): void {
            const words = new Order<string>("a");
            const numbers = new Order<int32>(1);
            if (!words.find("b") || !numbers.find(2)) throw new Error("keys");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    assert.equal(runOutput(files, "generic-inputs", undefined, [], memoryCheck()), "");
});

test("a stored callback signature supplies no owned type arguments to storage bounds", () => {
    const source = `
        class Maker<T, U> {
            make: (x: T) => origins<U, never>;
            constructor(make: owned<(x: T) => origins<U, never>>) { this.make = move(make); }
            run(x: T): origins<U, never> { return this.make(x); }
        }
        export function main(): void {
            const size = new Maker<string, uint32>(x => x === "a" ? 1 : 2);
            const next = new Maker<int32, int32>(x => x + 1);
            if (size.run("a") !== 1 || next.run(4) !== 5) throw new Error("maker");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    assert.equal(runOutput(files, "generic-maker", undefined, [], memoryCheck()), "");
});

test("a kept value uses one Rc constructor and retains the executor for release", async () => {
    const source = `
        import { Rc } from "common:rc";
        async function pause(): Task<void> {}
        class Job {
            work: Task<void>;
            constructor() { this.work = pause(); }
        }
        class Entry<T> {
            value: T;
            constructor(value: owned<T>) { this.value = move(value); }
        }
        function pending<T>(value: owned<T>): Rc<Entry<T>> {
            return new Rc<Entry<T>>(new Entry<T>(move(value)));
        }
        export async function main(): Task<void> {
            const n = pending<int32>(7);
            const active = new Rc<Job>(new Job());
            if (n.value.value !== 7 || !active.ptrEq(active)) throw new Error("constructor");
            await pause();
        }
    `;
    const output = await emitInstalled("constructor-executor", { "main.ts": source }, undefined, ["lang:all"]);
    const rc = generated(output, "tsonic_program/tsonic/common/rc");
    assert.equal(rc.match(/^struct Rc\[/gm)?.length, 1);
    const methods = rc.match(/^struct Rc\[.*\n(?:[ \t]+.*\n|\n)*/m)?.[0];
    assert.ok(methods);
    assert.deepEqual(methods.match(/def __init__\(.*var value: .*\)/g), ["def __init__(out self, var value: Self.T)"]);
    assert.doesNotMatch(rc, /def __init__\(out self: Rc\[/);
    assert.match(rc, /def release(?:_\d+)?\(executor: Executor, mut this: Rc\[Job\]\) raises Failure/);
    await runInstalled(output);
});

test("records use one release contract for an action and a native value", async () => {
    const source = `
        type Row<K, V> = { key: K; value: V };
        async function pause(): Task<void> {}
        class Action {
            pending: Task<void>;
            constructor() { this.pending = pause(); }
        }
        function store<K, V>(key: owned<K>, value: owned<V>): uint32 {
            const row: Row<K, V> = { key: move(key), value: move(value) };
            const rows: Row<K, V>[] = [move(row)];
            return rows.len();
        }
        export async function main(): Task<void> {
            if (store<string, Action>("a", new Action()) !== 1) throw new Error("action");
            if (store<string, uint32>("b", 2) !== 1) throw new Error("number");
            await pause();
        }
    `;
    const project = suspended(source);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/^struct Row(?:_\d+)?\[/gm)?.length, 1);
    assert.doesNotMatch(code, /^struct Row(?:_\d+)?\[.*\]\(Planned/m);
    await runSuspended(project, "record-ends");
});

test("generic locals and field replacement release the selected rows with their executor", async () => {
    const source = `
        async function pause(): Task<void> {}
        async function later(): Task<int32> { await pause(); return 2; }
        class Job {
            work: Task<int32>;
            constructor() { this.work = later(); }
        }
        class Row<T> {
            value: T;
            constructor(value: owned<T>) { this.value = move(value); }
        }
        class Table<T> {
            rows: Row<T>[];
            constructor() { this.rows = []; }
            add(this: mut<Table<T>>, value: owned<T>): void { this.rows.push(new Row<T>(move(value))); }
            clear(this: mut<Table<T>>): void { this.rows = []; }
        }
        function retire<T>(value: owned<T>): void { const row = new Row<T>(move(value)); }
        function fill<T>(a: owned<T>, b: owned<T>): uint32 {
            let table = new Table<T>();
            table.add(move(a));
            table.add(move(b));
            const count = table.rows.len();
            table.clear();
            return count;
        }
        export async function main(): Task<void> {
            retire<int32>(1);
            retire<Job>(new Job());
            if (fill<int32>(1, 2) !== 2 || fill<Job>(new Job(), new Job()) !== 2) throw new Error("rows");
            await pause();
        }
    `;
    const project = suspended(source);
    const code = project.files.map(file => file.text).join("\n");
    assert.equal(code.match(/^struct Row\[/gm)?.length, 1);
    assert.equal(code.match(/^struct Table\[/gm)?.length, 1);
    await runSuspended(project, "table-ends");
});

test("a direct loan across a pending turn keeps its owner and the evaluated position", async () => {
    const source = `
import { later as tick } from "./turn";
class Pair { value: int32; constructor(n: int32) { this.value = n; } }
class Holder { pair: Pair; constructor(n: int32) { this.pair = new Pair(n); } }
function select(i: mut<uint32>): uint32 { const old = i; i += 1; return old; }
async function field(row: owned<Holder>): Task<int32> {
    const item: borrow<Pair> = row.pair;
    await tick();
    return item.value;
}
async function change(rows: owned<Pair[]>, initial: uint32): Task<int32> {
    let i = initial;
    let item: mut<Pair> = rows[select(i)];
    if (i !== initial + 1) throw new Error("evaluation");
    i = 0;
    await tick();
    item.value += 10;
    if (i !== 0) throw new Error("repeated");
    return rows[1].value;
}
export async function main(): Task<void> {
    if (await field(new Holder(42)) !== 42) throw new Error("field");
    if (await change([new Pair(3), new Pair(7)], 1) !== 17) throw new Error("change");
    try { await change([new Pair(1)], 2); } catch (error) { return; }
    throw new Error("missing bound");
}
`;
    const project = suspended(source, false);
    await runSuspended(project, "frame-place");
});

test("a returned loan carries the selected position through a pending turn", async () => {
    const source = `
import { later as tick } from "./turn";
import { record as note, notes } from "./boundary";
class Sample { value: int32; constructor(n: int32) { this.value = n; } }
function position(i: uint32, tag: int32): uint32 { note(tag); return i; }
function choose(rows: Sample[], i: uint32, other: boolean): borrow<Sample, rows> {
    if (other) return rows[position(i + 1, 1)];
    return rows[position(i, 2)];
}
function ordinary(rows: Sample[]): int32 {
    const item: borrow<Sample> = choose(rows, 0, false);
    return item.value;
}
async function through(rows: owned<Sample[]>, other: boolean): Task<int32> {
    let i: uint32 = 0;
    const item: borrow<Sample> = choose(rows, i, other);
    i = 2;
    await tick();
    if (i !== 2) throw new Error("index variable");
    return item.value;
}
export async function main(): Task<void> {
    const samples: Sample[] = [new Sample(3), new Sample(6), new Sample(9)];
    if (ordinary(samples) !== 3) throw new Error("ordinary loan");
    if (await through(move(samples), true) !== 6) throw new Error("first return");
    if (await through([new Sample(7)], false) !== 7) throw new Error("second return");
    let failed = false;
    try { await through([new Sample(1)], true); } catch (error) { failed = true; }
    if (!failed) throw new Error("bound");
    const tags = notes();
    if (tags.len() !== 4 || tags[0] !== 2 || tags[1] !== 1 || tags[2] !== 2 || tags[3] !== 1) throw new Error("evaluation");
}
`;
    const project = suspended(source, true);
    await runSuspended(project, "returned-place");
});

test("a returned loan crosses two forwarding calls that reorder inputs", async () => {
    const source = `
import { later as tick } from "./turn";
class Pair { value: int32; constructor(x: int32) { this.value = x; } }
function pick(xs: Pair[], i: uint32): borrow<Pair, xs> { return xs[i]; }
function forward(n: uint32, rows: Pair[]): borrow<Pair, rows> { return pick(rows, n + 1); }
function relay(rows: Pair[], base: uint32): borrow<Pair, rows> { return forward(base, rows); }
function ordinary(rows: Pair[]): int32 {
    const item: borrow<Pair> = relay(rows, 0);
    return item.value;
}
async function wait(rows: owned<Pair[]>): Task<int32> {
    const item: borrow<Pair> = relay(rows, 0);
    await tick();
    return item.value;
}
export async function main(): Task<void> {
    const list: Pair[] = [new Pair(1), new Pair(2)];
    if (ordinary(list) !== 2) throw new Error("ordinary");
    if (await wait(move(list)) !== 2) throw new Error("forwarded");
    try { await wait([new Pair(1)]); } catch (error) { return; }
    throw new Error("missing bound");
}
`;
    const project = suspended(source, false);
    await runSuspended(project, "forwarded-place");
});

test("a later failing cleanup discards the returned owner once", async () => {
    const source = `import { drop } from "lang:classes";

import { record as note, notes } from "./boundary";
import { later as tick } from "./turn";
async function pending(): Task<void> {
    try { await tick(); } finally { throw new Error("outer"); }
}
class Entry {
    readonly n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Entry>): void { note(this.n); }
}
class Outer {
    readonly fail: boolean;
    constructor(fail: boolean) { this.fail = fail; }
    @drop end(this: mut<Outer>): void {
        note(2);
        if (this.fail) { const closing = pending(); }
    }
}
function produce(fail: boolean): Entry {
    const outer = new Outer(fail);
    const inner = new Entry(1);
    return new Entry(3);
}
function consume(fail: boolean): void {
    const item = produce(fail);
    note(4);
    if (item.n !== 3) throw new Error("result");
}
export function main(): void {
    consume(false);
    const ok = notes();
    if (ok.len() !== 4 || ok[0] !== 1 || ok[1] !== 2 || ok[2] !== 4 || ok[3] !== 3) throw new Error("success");
    let caught = false;
    try { consume(true); } catch (error) { caught = error.message === "outer"; }
    const failed = notes();
    if (!caught || failed.len() !== 3 || failed[0] !== 1 || failed[1] !== 2 || failed[2] !== 3) throw new Error("failure");
}
`;
    const project = suspended(source, true);
    await runSuspended(project, "lose-late");
});

test("indirect mutable elements restore the list before result and failure", () => {
    const source = `
type Change = (a: mut<int32>, b: mut<int32>) => int32;
type Action = (a: mut<int32>, b: mut<int32>) => void;
function change(a: mut<int32>, b: mut<int32>): int32 {
    a += 1; b += a; return b;
}
function fail(a: mut<int32>, b: mut<int32>): void {
    a += 2; b -= 3; throw new Error("changed");
}
function left(xs: mut<int32[]>, f: Change): int32 { return f(xs[0], xs[1]); }
function right(xs: mut<int32[]>, f: Change): int32 { return f(xs[1], xs[0]); }
function stop(xs: mut<int32[]>, f: Action): void { f(xs[0], xs[1]); }
export function main(): void {
    let xs: int32[] = [5,6];
    if (left(xs, change) !== 12 || xs[0] !== 6 || xs[1] !== 12) throw new Error("left");
    if (right(xs, change) !== 19 || xs[0] !== 19 || xs[1] !== 13) throw new Error("right");
    let ys: int32[] = [2,5,17];
    if (left(ys, change) !== 8 || ys[0] !== 3 || ys[1] !== 8 || ys[2] !== 17) throw new Error("middle");
    let caught: int32 = 0;
    try { stop(ys, fail); } catch (e) {
        if (e.message === "changed" && ys.len() === 3 && ys[0] === 5 && ys[1] === 5 && ys[2] === 17) caught += 1;
    }
    let short: int32[] = [6];
    try { stop(short, fail); } catch (e) { if (short.len() === 1 && short[0] === 6) caught += 2; }
    if (caught !== 3) throw new Error("restoration");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    assert.equal(runOutput(files, "indirect-elements"), "");
});

test("indirect changes exclude a third live loan to the last list element", () => {
    const source = `
function update(a: mut<int32>, b: mut<int32>): void { a += 1; b += 2; }
function withLoan(xs: mut<int32[]>, f: (a: mut<int32>, b: mut<int32>) => void): int32 {
    const held: borrow<int32> = xs[2];
    f(xs[0], xs[1]);
    return held;
}
export function main(): void {
    let xs: int32[] = [1,2,3];
    if (withLoan(xs, update) !== 3) throw new Error("last");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.doesNotMatch(entry, /\.swap_elements\(|\.pop\(/);
});

test("indirect mutable strings move back without a copy of the list", () => {
    const source = `
function update(a: mut<string>, b: mut<string>): void { a += "x"; b += "y"; }
function apply(xs: mut<string[]>, f: (a: mut<string>, b: mut<string>) => void): void { f(xs[1], xs[0]); }
export function main(): void {
    let xs: string[] = ["a","b","c"];
    apply(xs, update);
    if (xs[0] !== "ay" || xs[1] !== "bx" || xs[2] !== "c") throw new Error("values");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    assert.equal(runOutput(files, "indirect-strings"), "");
});

test("UTF-8 positions accept the end, enforce byte boundaries and are offsets in every text", async () => {
    const source = `
import { at8, offset8, offset16, slice, start, end as finish } from "common:text";
function check(s: string, equal: string, different: string): void {
    const b = at8(s, 5);
    const end = at8(s, 6);
    if (b === null || end === null) throw new Error("boundaries");
    if (offset8(s, b) !== 5 || offset16(s, b) !== 3 || slice(s, b) !== "b") throw new Error("b");
    if (offset8(s, end) !== 6 || end.compare(finish(s)) !== 0 || offset8(equal, b) !== 5) throw new Error("end");
    const first = at8(s, 0);
    if (first === null || first.compare(start(s)) !== 0 || at8(s, 1) === null) throw new Error("start");
    if (at8(s, 2) !== null || at8(s, 3) !== null || at8(s, 4) !== null) throw new Error("continuation");
    if (at8(s, 7) !== null || at8(s, 4294967295) !== null) throw new Error("outside");
    if (offset8(different, end) !== 6 || slice(different, b) !== "c") throw new Error("offset");
}
export function main(): void { check("a😀b", "a😀" + "b", "a😀c"); }
`;
    const app = await emitInstalled("byte-positions", { "main.ts": source });
    const entry = generated(app);
    assert.match(entry, /at8\(/);
    assert.doesNotMatch(entry, /textbytes\(/);
    const result = limited(await buildInstalled(app, ["-O3"]), []);
    assert.equal(result.code, 0, result.errors);
    assert.equal(result.out, "");
});

test("closed function choices keep only their number through a record", () => {
    const source = `type Apply = (n: int32) => int32;
class Action {
    f: Apply;
    constructor(f: owned<Apply>) { this.f = move(f); }
}
function triple(n: int32): int32 { return n * 3; }
function choose(first: boolean): Apply {
    if (first) return triple;
    return (x: int32): int32 => x + 1;
}
export function main(): void {
    const a = new Action(choose(true));
    const b = new Action(choose(false));
    if (a.f(5) !== 15 || b.f(5) !== 6) throw new Error("function number");
}`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /var code: UInt32/);
    assert.doesNotMatch(code, /noobject|var object:|UnsafeAnyOrigin/);
    assert.equal(runOutput(files, "closed-functions"), "");
});

test("a single function type can receive a capture and an empty alternative", () => {
    const source = `type Apply = (n: int32) => int32;
function choose(first: boolean, step: int32): origins<Apply, step> {
    if (first) return (x: int32): int32 => x * 3;
    return move((x: int32): int32 => x + step);
}
export function main(): void {
    const a = choose(true, 4);
    const b = choose(false, 4);
    if (a(5) !== 15 || b(5) !== 9) throw new Error("environment");
}`;
    const { files } = projectsOf({ source }).projects[0];
    assert.equal(runOutput(files, "mixed-functions"), "");
});

test("an index variable that nothing changes stands at the check, the read and the store", () => {
    const source = `
        class Index {
            private heads: uint32[];
            constructor() { this.heads = [0, 0]; }
            set(this: mut<Index>, h: uint32, slot: uint32): uint32 {
                const at = h & (this.heads.len() - 1);
                const chain = this.heads[at];
                this.heads[at] = slot;
                return chain;
            }
        }
        export function main(): void {
            let index = new Index();
            index.set(1, 2);
            if (index.set(1, 3) !== 2 || index.set(3, 4) !== 3) throw new Error("index");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.match(code, /checkindex\(at, count, [^)]*\)\n        var chain: UInt32 = self\.heads\[at\]/);
    assert.match(code, /checkindex\(at, length, [^)]*\)\n        self\.heads\[at\] = slot/);
    assert.equal(runOutput(files, "stable-index"), "");
});

test("a change through an element leaves its index variable in place, and an assigned index keeps its value", () => {
    const source = `
        export function named(xs: mut<int32[]>, i: uint32): int32 {
            let p: mut<int32> = xs[i];
            p += 4;
            return p;
        }
        export function moved(xs: mut<int32[]>, start: uint32): int32 {
            let i = start;
            let p: mut<int32> = xs[i];
            i = 0;
            p += 4;
            return p + int32(i);
        }
        export function main(): void {
            let xs: int32[] = [1, 2];
            if (named(xs, 1) !== 6 || moved(xs, 1) !== 10 || xs[0] !== 1) throw new Error("index");
        }
    `;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.find(file => file.path.endsWith("entry.mojo")).text;
    assert.match(code, /checkindex\(i, [^)]*\)\n    ref p = xs\[i\]/);
    assert.match(code, /checkindex\(x_index, [^)]*\)\n    ref p = xs\[x_index\]/);
    assert.equal(runOutput(files, "changed-element"), "");
});

test("an open result constructs its union with the parameters of the destination", async () => {
    const source = `
class One<T> { value: origins<T, x>; constructor(x: owned<T>) { this.value = move(x); } }
class Two<T> { value: origins<T, x>; constructor(x: owned<T>) { this.value = move(x); } }
class Bad {}
type Kind<T> = One<T> | Two<T>;
type Result<T> = One<T> | Bad;
function which<T>(x: Kind<T>): int32 { return is<One<T>>(x) ? 1 : 2; }
function choose<T>(x: owned<T>, first: boolean): Kind<T> {
    if (first) { return new One<T>(move(x)); }
    return new Two<T>(move(x));
}
function maybe<T>(x: owned<T>, ok: boolean): Result<T> {
    const result: Result<T> = ok ? new One<T>(move(x)) : new Bad();
    return move(result);
}
function success<T>(x: Result<T>): boolean { return is<One<T>>(x); }
export function main(): void {
    const left = choose<int32>(42, true);
    const right = choose<string>("a", false);
    if (which<int32>(left) !== 1 || which<string>(right) !== 2) throw new Error("alternatives");
    if (which<string>(choose<string>("b", true)) !== 1 || which<int32>(choose<int32>(7, false)) !== 2) throw new Error("reversed");
    if (!success<string>(maybe<string>("x", true)) || success<int32>(maybe<int32>(3, false))) throw new Error("constant");
}
`;
    const output = await emitInstalled("open-result", { "main.ts": source }, undefined, ["lang:all"]);
    await runInstalled(output);
});

test("generic arrows preserve the type identity of their own application", async () => {
    const source = `import { typeid } from "lang:ast";

function key<T>(): uint32 { return typeid<T>(); }
function direct<T>(): uint32 {
    const read = (): uint32 => typeid<T>();
    return read();
}
function nested<T>(): uint32 {
    const read = (): uint32 => {
        const inner = (): uint32 => typeid<T>();
        return inner();
    };
    return read();
}
function forwarded<T>(): uint32 {
    const read = (): uint32 => {
        const inner = (): uint32 => key<T>();
        return inner();
    };
    return read();
}
class Store {
    call: () => uint32;
    constructor(call: owned<() => uint32>) { this.call = move(call); }
}
function store<T>(): Store { return new Store(() => typeid<T>()); }
export function main(): void {
    if (direct<int32>() !== typeid<int32>() || direct<string>() !== typeid<string>()) throw new Error("direct");
    if (nested<int32>() !== typeid<int32>() || nested<string>() !== typeid<string>()) throw new Error("nested");
    if (forwarded<int32>() !== typeid<int32>() || forwarded<string>() !== typeid<string>()) throw new Error("forwarded");
    const first = store<string>();
    const second = store<int32>();
    if (first.call() !== typeid<string>() || second.call() !== typeid<int32>()) throw new Error("stored");
}
`;
    const output = await emitInstalled("arrow-types", { "main.ts": source }, undefined, ["lang:all"]);
    await runInstalled(output);
});

test("a read of a whole tagged union or optional shares the parameter result with a scalar and text", async () => {
    const source = `
class Left { n: int32; constructor(n: int32) { this.n = n; } }
class Right { n: int32; constructor(n: int32) { this.n = n; } }
type Part = Left | Right;
class Visits {
    count: int32;
    constructor() { this.count = 0; }
    index(this: mut<Visits>): uint32 { this.count += 1; return 0; }
}
function item<T>(items: T[], index: uint32): borrow<T, items> {
    return items[index];
}
class Shelf<T> {
    items: T[];
    constructor(items: owned<T[]>) { this.items = move(items); }
    peek(index: uint32): borrow<T, this> { return item<T>(this.items, index); }
}
function check(value: Part): int32 {
    if (is<Left>(value)) return value.n;
    return -value.n;
}
export function main(): void {
    const parts = new Shelf<Part>([new Left(31), new Right(12)]);
    const choices = new Shelf<Left | null>([new Left(17), null]);
    const names = new Shelf<string | null>([null, "word"]);
    const numbers = new Shelf<int32>([42]);
    const words = new Shelf<string>(["item"]);
    let visits = new Visits();
    const first: borrow<Left | null> = choices.peek(visits.index());
    const last: borrow<string | null> = names.peek(1);
    if (visits.count !== 1) throw new Error("evaluated twice");
    if (first === null || first.n !== 17 || choices.peek(1) !== null) throw new Error("optional object");
    if (last === null || last !== "word" || names.peek(0) !== null) throw new Error("optional text");
    if (check(parts.peek(0)) !== 31 || check(parts.peek(1)) !== -12) throw new Error("union");
    if (numbers.peek(0) !== 42 || words.peek(0) !== "item") throw new Error("scalar or text");
}
`;
    const output = await emitInstalled("whole-return", { "main.ts": source }, undefined, ["lang:all"]);
    const code = generated(output);
    assert.equal(code.match(/^ *def peek(?:_\w+)?[\[(]/gm)?.length, 1);
    assert.equal(code.match(/^ *def item(?:_\w+)?[\[(]/gm)?.length, 1);
    assert.match(code, /def peek[^\n]* -> ReadOf\[/);
    await runInstalled(output);
});

test("an optional assembled from an arm lends its payload and a stored optional keeps its table origin", async () => {
    const source = `
class Row { n: int32; constructor(n: int32) { this.n = n; } }
class Table<T> {
    rows: T[];
    constructor(rows: owned<T[]>) { this.rows = move(rows); }
    at(index: uint32): borrow<T, this> { return this.rows[index]; }
    append(this: mut<Table<T>>, row: owned<T>): void { this.rows.push(move(row)); }
}
function present(row: Row, take: boolean): borrow<Row | null, row> {
    return take ? row : null;
}
export function main(): void {
    let table = new Table<Row | null>([new Row(5), null]);
    const row: borrow<Row | null> = table.at(0);
    if (row === null) throw new Error("absent");
    const other: borrow<Row | null> = present(row, true);
    if (other === null || other.n !== 5 || present(row, false) !== null) throw new Error("projection");
    table.append(null);
}
`;
    const output = await emitInstalled("optional-supply", { "main.ts": source }, undefined, ["lang:all"]);
    const code = generated(output);
    assert.match(code, /def present[^\n]* -> Optional\[Pointer\[Row,/);
    await runInstalled(output);
    const invalid = source
        .replace("    table.append(null);", "")
        .replace("    if (row === null)", "    table.append(null);\n    if (row === null)");
    await assert.rejects(
        emitInstalled("optional-conflict", { "main.ts": invalid }, undefined, ["lang:all"]),
        /LOAN02|ACCESS03/,
    );
});

test("two mutable inputs stay disjoint through a member and two open callers", () => {
    const source = `
class Count {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
function mark(a: mut<Count>, b: mut<Count>): void {
    a.n += 1;
    b.n += 2;
}
interface Rule { update(this: mut<this>): void; }
class Pair implements Rule {
    a: mut<Count, a>;
    b: mut<Count, b>;
    constructor(a: mut<Count>, b: mut<Count>) { this.a = a; this.b = b; }
    update(this: mut<Pair>): void { mark(this.a, this.b); }
}
class Simple implements Rule {
    count: int32;
    constructor() { this.count = 0; }
    update(this: mut<Simple>): void { this.count += 3; }
}
function meet<R extends Rule>(rule: mut<R>): void { rule.update(); }
function collect<R extends Rule>(rule: mut<R>): void { meet<R>(rule); }
function route<R extends Rule>(rule: mut<R>): void { collect<R>(rule); }
export function main(): void {
    let a = new Count(1);
    let b = new Count(10);
    let rule = new Pair(a, b);
    let plain = new Simple();
    route<Pair>(rule);
    route<Simple>(plain);
    if (a.n !== 2 || b.n !== 12 || plain.count !== 3) throw new Error("answers");
}
`;
    const create = "let rule = new Pair(a, b);";
    const indirect = source.replace(create, "let x: mut<Count> = a; let y: mut<Count> = b; let rule = new Pair(x, y);");
    const conflict = indirect.replace("let y: mut<Count> = b;", "let y: mut<Count> = a;");
    const fixed = conflict.replace("let x:", "const x:").replace("let y:", "const y:");
    const direct = source.replace(create, "let rule = new Pair(a, a);");
    assert.throws(() => projectsOf({ source: direct }), /The case is refused: .*ACCESS03/);
    assert.throws(() => projectsOf({ source: conflict }), /The case is refused: .*LOAN02/);
    assert.throws(() => projectsOf({ source: fixed }), /The case is refused: .*ACCESS01/);
    for (const [name, program] of [
        ["direct", source],
        ["aliases", indirect],
    ]) {
        const { files } = projectsOf({ source: program }).projects[0];
        const code = files.map(file => file.text).join("\n");
        assert.doesNotMatch(code, /MutUnsafeAnyOrigin|unsafe_mut_cast/);
        for (const caller of ["meet", "collect", "route"]) {
            const declarations = code
                .split("\n")
                .filter(line => line.startsWith("def " + caller + "[") || line.startsWith("def " + caller + "_"));
            assert.equal(declarations.length, 1, declarations.join("\n"));
            // The module already defines the free function update.
            assert.match(declarations[0], /update_1: def\(mut R\) thin -> None/);
        }
        assert.match(code, /def meet\[[^\n]+\n    update_1\(rule\)/);
        assert.match(code, /meet\[R, update_1\]\(rule\)/);
        assert.match(code, /collect\[R, update_1\]\(rule\)/);
        assert.match(code, /route\[Simple, Simple\.update\]\(plain\)/);
        assert.match(
            code,
            /route\[type_of\(rule\), update\[type_of\(rule\)\.a_origin, type_of\(rule\)\.b_origin\]\]\(rule\)/,
        );
        assert.equal(runOutput(files, "two-changes-" + name), "");
    }
    // Visiting the native method first must not select a different convention.
    const reversed = source.replace(
        "route<Pair>(rule);\n    route<Simple>(plain);",
        "route<Simple>(plain);\n    route<Pair>(rule);",
    );
    const { files } = projectsOf({ source: reversed }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(code, /route\[Simple, Simple\.update\]\(plain\)[\s\S]*route\[type_of\(rule\), update\[/);
    assert.equal(runOutput(files, "two-changes-reversed"), "");
});

test("forwarded members keep distinct parameters, returns and failure paths", () => {
    const source = `
class Count { n: int32; constructor(n: int32) { this.n = n; } }
function mark(a: mut<Count>, b: mut<Count>): void { a.n += 1; b.n += 2; }
interface Rule {
    update(this: mut<this>): void;
    apply(this: mut<this>, n: int32): int32;
}
class Pair implements Rule {
    a: mut<Count, a>;
    b: mut<Count, b>;
    constructor(a: mut<Count>, b: mut<Count>) { this.a = a; this.b = b; }
    update(this: mut<Pair>): void { mark(this.a, this.b); }
    apply(this: mut<Pair>, n: int32): int32 {
        if (n < 0) throw new Error("negative");
        mark(this.a, this.b);
        return n + 2;
    }
}
class Simple implements Rule {
    count: int32;
    constructor() { this.count = 0; }
    update(this: mut<Simple>): void { this.count += 3; }
    apply(this: mut<Simple>, n: int32): int32 {
        if (n < 0) throw new Error("negative");
        this.count += n;
        return n + 5;
    }
}
function use<R extends Rule>(rule: mut<R>, n: int32): int32 {
    rule.update();
    return rule.apply(n);
}
function route<R extends Rule>(rule: mut<R>, n: int32): int32 { return use<R>(rule,n); }
export function main(): void {
    let a=new Count(1);
    let b=new Count(10);
    let rule=new Pair(a,b);
    let plain=new Simple();
    if (route<Simple>(plain, 4) !== 9 || plain.count !== 7) throw new Error("method");
    if (route<Pair>(rule, 2) !== 4) throw new Error("function");
    try { route<Pair>(rule, -1); } catch (error) {
        if (a.n !== 4 || b.n !== 16) throw new Error("order");
        return;
    }
    throw new Error("missing failure");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.match(
        code,
        /update_1: def\(mut R\) thin -> None, apply_1: def\(mut R, Int32\) raises Failure thin -> Int32/,
    );
    assert.match(code, /route\[Simple, Simple\.update, Simple\.apply\]/);
    assert.equal(runOutput(files, "forwarded-members"), "");
});
