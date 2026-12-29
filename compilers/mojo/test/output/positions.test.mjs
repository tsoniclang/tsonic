import { emitInstalled, generated, buildInstalled } from "../command/installed.mjs";
import { limited } from "../support/build.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { runAll } from "../support/adapter.mjs";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

for (const captures of [false, true]) {
    test(`shared cells carry the origins of a stored callback into enclosing records (captures ${captures})`, async () => {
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
        const check = captures ? assert.match : assert.doesNotMatch;
        check(code, /struct SharedCell_\d+\[origin_r:/);
        check(code, /struct SharedOwner_\d+\[origin_r:/);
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
    const code = project.files.map(f => f.text).join("\n");
    assert.doesNotMatch(code, /Keep\[(?:Mutable)?Pointer\[Pair/);
    assert.match(code, /frame\.row\.at\(\)\.pair\.value/);
    assert.match(code, /frame\.rows\.at\(\)\[Int\(frame\.\w+\.at\(\)\)\]\.value/);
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
    const code = project.files.map(f => f.text).join("\n");
    assert.match(code, /def choose_position\(.*\) raises Failure -> UInt32:/);
    assert.match(code, /def choose\(.*\) raises Failure -> Pointer\[Sample/);
    assert.match(code, /var item: Optional\[UInt32\]/);
    assert.match(code, /frame\.item = Optional\(choose_position\(/);
    assert.match(code, /frame\.rows\.at\(\)\[Int\(frame\.item\.value\(\)\)\]\.value/);
    assert.doesNotMatch(code, /(?:Keep|Optional)\[Pointer\[Sample/);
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
    const code = project.files.map(f => f.text).join("\n");
    for (const name of ["relay", "forward", "pick"]) {
        assert.match(code, new RegExp(`def ${name}_position\\(.*\\) raises Failure -> UInt32:`));
    }
    assert.match(code, /frame\.item = Optional\(relay_position\(/);
    assert.doesNotMatch(code, /(?:Keep|Optional)\[Pointer\[Pair/);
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
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.equal((entry.match(/\.swap_elements\(/g) ?? []).length, 6, entry);
    assert.match(entry, /\.pop\(\)[\s\S]*\.call\([\s\S]*finally:[\s\S]*\.append\([\s\S]*\.swap_elements\(/);
    assert.doesNotMatch(entry, /lend(?:mut)?\(|unsafe_origin_cast/);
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
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.match(entry, /\.append\(\w+\^\)/);
    assert.equal(runOutput(files, "indirect-strings"), "");
});

test("UTF-8 positions accept the end and enforce byte boundaries and text ownership", async () => {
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
    try { const value = offset8(different, end); }
    catch (e) { return; }
    throw new Error("foreign");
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
    const types = files.find(file => file.path === "tsonic_types.mojo").text;
    assert.match(types, /var code: UInt32/);
    assert.doesNotMatch(files.map(file => file.text).join("\n"), /noobject|var object:|UnsafeAnyOrigin/);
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
