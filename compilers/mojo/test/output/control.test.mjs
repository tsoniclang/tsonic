import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { runMojo, scratch } from "../support/build.mjs";
import { turnSupport } from "../support/join.mjs";
import { projectsOf } from "../support/emission.mjs";

function runOutput(files, label, program) {
    const dir = scratch(label);
    for (const file of files) {
        const path = join(dir, file.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, file.text);
    }
    const main = join(dir, program === undefined ? "start.mojo" : "main.mojo");
    if (program !== undefined) {
        writeFileSync(main, program);
    }
    const result = runMojo(main, ["-I", resolve("dist/mojo")]);
    assert.equal(result.code, 0, result.errors);
    return result.out;
}

const source = `
export function add(a: int32, b: int32, c: int32): int32 { return a + b * c; }
function bump(n: mut<int32>): int32 { n += 10; return 1; }
export function order(n: mut<int32>): int32 { return n + bump(n); }
export function count(limit: int32): int32 {
    let n: int32 = 0;
    while (n < limit) { n += 1; }
    if (true) n += 1;
    return n;
}
export function choose(n: int32): int32 {
    switch (n) {
        case 1: return 42;
        case 2: return 7;
        default: return 0;
    }
}
export function last(n: mut<int32>): int32 {
    try { return n; } finally { n += 1; }
}
export function both(x: boolean, n: mut<int32>): int32 {
    try { if (x) return 1; return 2; } finally { n += 1; }
}
`;

const { files } = projectsOf({ source, library: true }).projects[0];
const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;

test("the shared guard and the ordered reads give native expressions", () => {
    assert.match(entry, /return a \+ b \* c/);
    assert.match(entry, /while n < limit:/);
    assert.doesNotMatch(entry, /_ = True|if True:|if False:/);
    assert.match(entry, /match n:\s+case 1:[\s\S]*case 2:[\s\S]*case _:/);
    const tail = entry.split("def last(")[1].split("\ndef ")[0];
    assert.doesNotMatch(tail, /while True:|\bway\b|\bbreak\b|unreached/);
});

test("the first operand and pending result keep their old values through later changes", () => {
    const out = runOutput(
        files,
        "control",
        `from tsonic_program.app.entry import add, order, count, choose, last, both

def main():
    print(add(2, 3, 4), count(0), count(3))
    print(choose(1), choose(2), choose(3))
    var n: Int32 = 1
    var saved = order(n)
    print(saved, n)
    var before = last(n)
    print(before, n)
    var first = both(True, n)
    var second = both(False, n)
    print(first, second, n)
`,
    );
    assert.equal(out, "14 1 4\n42 7 0\n2 11\n11 12\n1 2 14\n");
});

test("only stored fields supply origins to the running frame and the unopened inputs", () => {
    const source = `
async function seed(n: int32): Task<int32> { return n; }
export async function score(n: int32): Task<int32> {
    const first = await seed(n);
    const values: int32[] = [first, 2];
    const twice = (x: int32): int32 => x + x;
    let total: int32 = 0;
    for (const x of values) { total += twice(x); }
    return total;
}
function* generate(n: owned<int32>): Sequence<int32> {
    const values: int32[] = [n, 2];
    for (const x of values) { yield x; }
}
export function collect(n: int32): int32 {
    let total: int32 = 0;
    for (const x of generate(n)) { total += x; }
    return total;
}
`;
    const { files } = projectsOf({ source, library: true }).projects[0];
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.match(entry, /struct score_frame\(Suspended\):/);
    assert.match(entry, /var child: Space\[seed_frame\]/);
    assert.match(entry, /return score_step\(self, loop\)/);
    assert.match(entry, /struct generate_inputs\(Unopened\):/);
    assert.match(entry, /struct generate_frame\[origin_r: ImmOrigin\]\(Stepped\):/);
    assert.match(entry, /Keep\[Pointer\[List\[Int32\], Self.origin_r\]\]/);
    const out = runOutput(
        files,
        "frame-fields",
        `from tsonic_program.app.entry import score, collect
from tsonic_runtime.frame import finish
from tsonic_frames import newloop

def main():
    var loop = newloop()
    try:
        var pending = score(loop, 17)
        print(finish(pending^, loop, "score"))
        print(collect(loop, 17))
    except failure:
        print("failed")
    try:
        loop^.end()
    except failure:
        print("failed to end")
`,
    );
    assert.equal(out, "38\n19\n");
});

test("an index runs once and a failed bound stops the right hand side", () => {
    const source = `
function next(n: mut<uint32>): uint32 { const i = n; n += 1; return i; }
function changed(n: mut<int32>): int32 { n += 1; return 33; }
export function readAt(xs: int32[], n: mut<uint32>): int32 {
    try { return xs[next(n)]; } catch (e) { return -1; }
}
export function store(xs: mut<int32[]>, i: uint32, n: mut<int32>): void {
    try { xs[i] = changed(n); } catch (e) { }
}
export function main(): void {
    let xs: int32[] = [7];
    let i: uint32 = 0;
    let count: int32 = 0;
    if (readAt(xs, i) !== 7 || i !== 1) throw new Error("first read");
    if (readAt(xs, i) !== -1 || i !== 2) throw new Error("second read");
    store(xs, 1, count);
    if (xs[0] !== 7 || count !== 0) throw new Error("failed store");
    store(xs, 0, count);
    if (xs[0] !== 33 || count !== 1) throw new Error("store");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.match(entry, /checkindex/);
    assert.doesNotMatch(entry, /Pointer\[|UnsafeAnyOrigin|checkedelement/);
    assert.equal(runOutput(files, "index"), "");
});

test("local loans use native references and keep their index through a change", () => {
    const source = `
function next(n: mut<uint32>): uint32 { const before = n; n += 1; return before; }
function count(n: mut<int32>): int32 { n += 1; return 2; }
export function round(xs: mut<int32[]>, n: mut<uint32>, right: mut<int32>): void {
    xs[next(n)] += count(right);
}
export function named(xs: mut<int32[]>, i: uint32): int32 {
    let p: mut<int32> = xs[i];
    p += 4;
    return p;
}
export function alias(a: mut<int32>): void {
    let x: mut<int32> = a;
    x = 3;
}
export function size(xs: int32[][], i: uint32): int32 {
    const x: borrow<int32[]> = xs[i];
    return x[0];
}
function protectedChange(xs: mut<int32[]>, n: mut<uint32>, events: mut<int32>): void {
    try { xs[next(n)] += count(events); } finally { events += 10; }
}
export function main(): void {
    let xs: int32[] = [7];
    let i: uint32 = 0;
    let events: int32 = 0;
    round(xs, i, events);
    if (xs[0] !== 9 || events !== 1 || i !== 1) throw new Error("first");
    if (named(xs, 0) !== 13 || xs[0] !== 13) throw new Error("alias");
    alias(events);
    if (events !== 3) throw new Error("input");
    const rows: int32[][] = [[9]];
    if (size(rows, 0) !== 9) throw new Error("read");
    let failed: boolean = false;
    try { protectedChange(xs, i, events); } catch (e) { failed = true; }
    if (!failed || events !== 13 || i !== 2) throw new Error("cleanup");
    i = 0;
    protectedChange(xs, i, events);
    if (events !== 24 || xs[0] !== 15 || i !== 1) throw new Error("success");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.match(entry, /ref p = xs\[Int\(/);
    assert.match(entry, /ref x = a/);
    assert.match(entry, /ref x = xs\[Int\(/);
    assert.doesNotMatch(entry, /Pointer\[|UnsafeAnyOrigin|lend(?:mut)?\(|ref \w+ = p\b/);
    assert.equal(runOutput(files, "references"), "");
});

test("two disjoint mutable elements keep one owner across modules and on failure", () => {
    const moduleOf = (module, text) => ({
        instance: "app",
        module,
        logical: module + ".ts",
        path: "src/" + module + ".ts",
        text,
    });
    const helpers = `
export function pair(a: mut<int32>, b: mut<int32>): void { a += 1; b += a; }
export function fail(a: mut<int32>, b: mut<int32>, n: mut<int32>): void {
    n += 1;
    a += b;
    throw new Error("reported");
}
`;
    const entry = `
import { pair, fail } from "./helpers.js";
function fixed(xs: mut<int32[]>): void { pair(xs[0], xs[1]); pair(xs[1], xs[0]); }
export function main(): void {
    let xs: int32[] = [5,6];
    fixed(xs);
    if (xs[0] !== 19 || xs[1] !== 13) throw new Error("order");
    let x: int32 = 5; let y: int32 = 6;
    pair(x,y);
    if (x !== 6 || y !== 12) throw new Error("ordinary");
    let array: int32[2] = [2, 7];
    pair(array[0], array[1]);
    if (array[0] !== 3 || array[1] !== 10) throw new Error("array");
    let count: int32 = 0;
    try { fail(xs[0], xs[3], count); } catch (e) { }
    if (count !== 0 || xs[0] !== 19) throw new Error("before failure");
    try { fail(xs[0], xs[1], count); } catch (e) { }
    if (count !== 1 || xs[0] !== 32) throw new Error("in call");
}
`;
    const modules = [moduleOf("entry", entry), moduleOf("helpers", helpers)];
    const { files } = projectsOf({ modules }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /(pair_elements(?:_\d+)?)\(xs, 0, 1\)[\s\S]*\1\(xs, 1, 0\)/);
    assert.match(code, /def pair\(mut a: Int32, mut b: Int32\)/);
    assert.match(code, /def fail\(mut items: List\[Int32\], a_index: Int, b_index: Int, mut n: Int32\)/);
    assert.equal(code.match(/def fail\(/g).length, 1);
    assert.doesNotMatch(code, /Pointer\[|UnsafeAnyOrigin|lend(?:mut)?\(/);
    assert.equal(runOutput(files, "elements"), "");
});

test("a scalar union selects by native type and consumes each present element once", () => {
    const source = `
function numberOrFlag(n: int32, yes: boolean): int32 | boolean {
    if (yes) return n;
    return true;
}
function value(x: int32 | boolean): int32 {
    if (is<boolean>(x)) return x ? 1 : 0;
    return x;
}
function widen(n: int32 | boolean): int32 | boolean | null { return n; }
function readWide(x: int32 | boolean | null): int32 {
    if (x === null) return -1;
    return value(x);
}
function optional(x: int32 | null): int32 | boolean | null { return x; }
function narrow(x: int32 | boolean | null): int32 | null {
    if (is<boolean>(x)) return null;
    return x;
}
function flag(x: boolean | int32 | null): int32 {
    if (is<boolean | int32>(x)) return 1;
    return 0;
}
export function main(): void {
    if (narrow(optional(null)) !== null || narrow(true) !== null) throw new Error("none");
    if (flag(optional(3)) !== 1 || flag(null) !== 0) throw new Error("two");
    let x = numberOrFlag(13,true);
    if (readWide(widen(x)) !== 13 || value(x) !== 13) throw new Error("copy");
    if (readWide(widen(numberOrFlag(2,false))) !== 1) throw new Error("flag");
    let items: (int32 | boolean)[] = [4, false];
    if (readWide(items.pop()) !== 0 || readWide(items.pop()) !== 4 || readWide(items.pop()) !== -1) throw new Error("pop");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /var payload: Variant\[/);
    assert.match(code, /\.payload\.isa\[Bool\]\(\)/);
    assert.match(code, /\.payload\[Int32\]/);
    assert.match(code, /\.isa\[NoneType\]\(\)/);
    assert.equal(code.match(/items\.pop\(\)/g)?.length, 3);
    assert.equal(code.match(/def present\(/g)?.length, 1);
    assert.doesNotMatch(code, /tsonic_runtime\.arm|\.words|\.tag|Pointer\[|Unsafe/);
    assert.equal(runOutput(files, "scalar-union"), "");
});

test("the native call result spans both handlers and each path ends both owners once", () => {
    const source = `
import { record as note, notes, apply } from "./boundary";
class Ticket {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Ticket>): void { note(this.n); }
}
function number(x: int32): int32 {
    if (x === 0) throw new Error("body");
    return x + 2;
}
function answer(): int32 { return 3; }
function fail(): int32 { throw new Error("inner"); }
function calculate(f: () => int32, x: int32): int32 {
    const a = new Ticket(1);
    const b = new Ticket(2);
    const first = apply(f);
    const second = number(x);
    return first + second;
}
function check(): void {
    const log = notes();
    if (log.count !== 2 || log[0] !== 2 || log[1] !== 1) throw new Error("order");
}
export function main(): void {
    if (calculate(answer, 3) !== 8) throw new Error("value");
    check();
    let caught: int32 = 0;
    try { calculate(answer, 0); } catch (e) { if (e.message === "body") caught += 1; }
    check();
    try { calculate(fail, 3); } catch (e) { if (e.message === "inner") caught += 2; }
    check();
    if (caught !== 3) throw new Error("failure");
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.match(code, /var (\w+): Int32\n    try:\n        try:\n            \1 = apply\(/);
    assert.match(code, /var (\w+): Int32\n    try:\n        \1 = number\(x\)/);
    assert.equal(runOutput(files, "private-handler"), "");
});

test("only a shared ordered choice becomes a native match", () => {
    const source = `
function choose(n: int32, count: mut<int32>): int32 {
    if (1 === n) return 12;
    else if (n === 2) return 19;
    else { count += 1; return 20; }
}
function duplicate(n: int32): int32 {
    if (n === 4) return 10;
    else if (n === 4) return 11;
    return 1;
}
function changed(n: mut<int32>): int32 {
    if (n === 1) return 7;
    n += 3;
    if (n === 2) return 9;
    return 3;
}
function nested(n: int32): int32 {
    return n === 1 ? 9 : n === 2 ? 2 : 8;
}
function assigned(n: int32): int32 {
    let result: int32 = 4;
    if (n === 1) result = 9;
    else if (n === 2) result = 2;
    else result *= 2;
    return result;
}
export function main(): void {
    let n: int32 = 0;
    if (choose(1, n) !== 12 || choose(2, n) !== 19 || n !== 0) throw new Error("order");
    if (choose(9, n) !== 20 || n !== 1) throw new Error("suffix");
    n = -1;
    if (changed(n) !== 9 || n !== 2) throw new Error("change");
    if (duplicate(4) !== 10 || duplicate(3) !== 1) throw new Error("repeat");
    if (nested(1) !== 9 || nested(2) !== 2 || nested(3) !== 8) throw new Error("nested");
    if (assigned(1) !== 9 || assigned(2) !== 2 || assigned(3) !== 8) throw new Error("write");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.find(f => f.path.endsWith("/entry.mojo")).text;
    const body = name => code.split("def " + name + "(")[1].split("\ndef ")[0];
    assert.match(body("choose"), /match n:\s+case 1:[\s\S]*case 2:[\s\S]*case _:\s+count \+= 1/);
    assert.match(body("assigned"), /match n:/);
    assert.doesNotMatch(body("changed"), /match /);
    assert.doesNotMatch(body("duplicate"), /match /);
    assert.equal(runOutput(files, "ordered-cases"), "");
});

test("an index alternative keeps its extent beside another index and its native number", () => {
    const source = `
export type Index_2 = boolean | int32;
type Both = Index<2> | Index<4> | uint32 | null;
export function read(x: Both): int32 {
    if (x === null) return 0;
    if (is<Index<2>>(x)) {
        const xs: int32[2] = [10, 11];
        return xs[x];
    }
    if (is<Index<4>>(x)) {
        const ys: int32[4] = [20, 21, 22, 23];
        return ys[x];
    }
    return x === 1 ? 31 : 32;
}
function widen(x: Index<2> | int32): Index<2> | uint32 | int32 { return x; }
function back(x: Index<2> | uint32 | int32): Index<2> | int32 {
    if (is<uint32>(x)) return -1;
    return x;
}
function pair(x: Index<2> | Index<4>): Both { return x; }
export function flag(x: Index_2): boolean { return is<boolean>(x); }
export function main(): void {
    const a = Index.from<2>(1);
    const b = Index.from<4>(1);
    const number: uint32 = 1;
    if (read(a) !== 11 || read(b) !== 21 || read(number) !== 31 || read(null) !== 0) throw new Error("arms");
    if (a === null || b === null) throw new Error("bad");
    if (read(pair(a)) !== 11 || read(pair(b)) !== 21) throw new Error("pair");
    if (!is<Index<2>>(back(widen(a))) || !flag(true)) throw new Error("back");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /\.payload\.isa\[Index_2\]\(\)/);
    assert.match(code, /\.payload\[Index_4\]\.value/);
    assert.equal(code.match(/struct Index_2\(/g)?.length, 1);
    assert.doesNotMatch(code, /tsonic_runtime\.arm|\.words|\.tag|Pointer\[|Unsafe/);
    assert.equal(runOutput(files, "index-alternatives"), "");
    const library = projectsOf({ source, library: true }).projects[0];
    const types = library.files.find(f => f.path === "tsonic_types.mojo").text;
    assert.match(types, /struct Index_2\(.*\):\s+var payload: Variant\[/);
    assert.match(types, /struct Index_2_1\(.*\):\s+var value: UInt32/);
});

test("ordered text parts retain widths, spelling, aliasing and failure order", () => {
    const source = [
        "class Label { text: string; constructor(text: string) { this.text = text; } }",
        "function bump(n: mut<int32>): int32 { n += 1; return n; }",
        'function stop(n: mut<int32>): string { n += 1; throw new Error("stop"); }',
        "function display(lo: int64, hi: uint64, flag: boolean, zero: float64): string {",
        "    return `π ${lo} ${hi} ${flag} ${!flag} ${zero}`;",
        "}",
        "export function main(): void {",
        "    const lo: int64 = -9223372036854775808;",
        "    const hi: uint64 = 18446744073709551615;",
        "    const shown = display(lo, hi, true, -0.0);",
        '    if (shown !== "π -9223372036854775808 18446744073709551615 true false -0") throw new Error(shown);',
        "    let n: int32 = 1;",
        "    let result = `${n}${bump(n)}${n}${bump(n)}`;",
        '    if (result !== "1223" || n !== 3) throw new Error("order");',
        "    result += `:${result}${n}`;",
        '    if (result !== "1223:12233") throw new Error("append");',
        '    let box = new Label("x");',
        "    box.text = `[${box.text}${n}]`;",
        '    if (box.text !== "[x3]") throw new Error("field");',
        "    try { result = `${bump(n)}${stop(n)}${bump(n)}`; }",
        '    catch (error) { if (n === 5 && result === "1223:12233") return; }',
        '    throw new Error("failed part");',
        "}",
    ].join("\n");
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.match(entry, /return String\("π "/);
    assert.doesNotMatch(entry, /import (?:join|piece|digits|truth)\b/);
    assert.equal(runOutput(files, "ordered-text"), "");
});

test("empty classes keep constructor effects and distinct nominal arms", () => {
    const source = `
class First implements Copy {}
class Second implements Copy {}
class Counted {
    constructor(count: mut<uint32>) { count += 1; }
}
function first(value: First | Second): boolean { return is<First>(value); }
export function main(): void {
    let count: uint32 = 0;
    const value = new Counted(count);
    let rows: First[] = [];
    rows.add(new First());
    rows.add(new First());
    if (count !== 1 || rows.count !== 2 || !first(rows[1]) || first(new Second())) throw new Error("empty");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.match(entry, /struct First[^:]*:\s+pass/);
    assert.doesNotMatch(entry, /\bnothing\b/);
    assert.equal(runOutput(files, "empty-classes"), "");
});

test("byte ranges check the owning text before order, and UTF-8 decodes own their bytes", () => {
    const source = `
function ranges(s: string, other: string): void {
    const pos = s.find("π");
    if (pos === null || s.slice(pos) !== "π🪴" || s.slice(s.start, pos) !== "a") throw new Error("range");
    if (s.slice(s.end) !== "" || s.slice(pos, pos) !== "") throw new Error("empty");
    if (s.slice(other.start, other.end) !== s) throw new Error("equal");
    let checked = false;
    const foreign = "another";
    try { const part = s.slice(s.end, foreign.start); }
    catch (error) { checked = error.message === "The position belongs to another text"; }
    if (!checked) throw new Error("foreign");
    try { const part = s.slice(s.end, s.start); }
    catch (error) { if (error.message === "The end is before the start") return; }
    throw new Error("order");
}
function decode(bytes: mut<uint8[]>): void {
    const result = string.fromBytes(bytes);
    bytes[0] = 65;
    if (result === null || result !== "π") throw new Error("copy");
    if (string.fromBytes(bytes.slice(1)) !== null) throw new Error("continuation");
    const empty = string.fromBytes(bytes.slice(2));
    if (empty === null || empty !== "") throw new Error("empty");
}
export function main(): void {
    ranges("aπ🪴", "aπ🪴");
    let bytes: uint8[] = [207, 128];
    decode(bytes);
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.equal(entry.match(/String\(from_utf8=/g)?.length, 1);
    assert.equal(entry.match(/\[byte=/g)?.length, 2);
    assert.doesNotMatch(entry, /unsafe_from_utf8|import (?:sliceto|slicefrom|textfrombytes)\b/);
    assert.equal(runOutput(files, "text-range"), "");
});

test("typed interface receivers keep the chosen read origin across modules", () => {
    const moduleOf = (module, text) => ({
        instance: "app",
        module,
        logical: module + ".ts",
        path: "src/" + module + ".ts",
        text,
    });
    const helpers = `
export interface Source<T> { read(): T; }
export function number(x: Source<int32>): int32 { return x.read(); }
export function word(x: Source<string>): string { return x.read(); }
export function count(x: Indexed<int32>): uint32 { return x.count(); }
`;
    const entry = `
import { type Source, number, word, count } from "./helpers.js";
class Cell<T extends Copy> implements Source<T> {
    v: T;
    constructor(v: T) { this.v = v; }
    read(): T { return this.v; }
}
class Pair implements Source<int32> {
    v: int32;
    constructor(v: int32) { this.v = v; }
    read(): int32 { if (this.v < 0) throw new Error("bad"); return this.v; }
}
export function main(): void {
    const a = new Cell<int32>(3);
    const b = new Pair(4);
    const c = new Cell<string>("text");
    if (number(a) !== 3 || number(b) !== 4 || word(c) !== "text") throw new Error("call");
    const list: int32[] = [1, 2, 3];
    if (count(list.slice(1)) !== 2) throw new Error("slice");
    try { const bad = new Pair(-1); number(bad); }
    catch (e) { if (e.message === "bad") return; }
    throw new Error("catch");
}
`;
    const modules = [moduleOf("entry", entry), moduleOf("helpers", helpers)];
    const { files } = projectsOf({ modules }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.doesNotMatch(code, /\b(?:known|objectof|knownview|viewobject|newobject)\b/);
    assert.match(code, /subject_0: Optional\[Pointer\[/);
    assert.match(code, /subject: Pointer\[/);
    assert.match(code, /subject: Span\[/);
    assert.equal(runOutput(files, "typed-receivers"), "");
});

test("typed union fields own and lend the selected non-scalar arm", () => {
    const source = `
class Cell {
    v: int32;
    constructor(n: int32) { this.v = n; }
}
function inspect(x: Cell | string | null): int32 {
    if (x === null) return -1;
    if (is<Cell>(x)) return x.v;
    if (x === "ok") return 2;
    throw new Error("bad string");
}
function increment(x: mut<Cell | string>): void {
    if (is<Cell>(x)) x.v += 1;
}
function widen(x: owned<Cell | string>): Cell | string | null {
    return move(x);
}
function consume(x: owned<Cell | string | null>): Cell {
    if (is<Cell>(x)) return move(x);
    throw new Error("no cell");
}
function copied(x: int32 | string): int32 | string { return x; }
function text(x: int32 | string): string {
    if (is<string>(x)) return x;
    return "number";
}
export function main(): void {
    let a: Cell | string = new Cell(6);
    increment(a);
    if (inspect(a) !== 7) throw new Error("loan");
    const b = consume(widen(move(a)));
    if (b.v !== 7) throw new Error("moved");
    const name: int32 | string = "yes";
    if (text(copied(name)) !== "yes" || text(name) !== "yes" || text(copied(2)) !== "number") throw new Error("copy");
    let xs: (Cell | string)[] = [new Cell(9), "ok"];
    if (inspect(xs.pop()) !== 2 || inspect(xs.pop()) !== 9 || inspect(xs.pop()) !== -1) throw new Error("pop");
    try { inspect("bad"); } catch (e) { if (e.message === "bad string") return; }
    throw new Error("failure");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /item_\d+: Optional\[Cell\]/);
    assert.match(code, /item_\d+: Optional\[Pointer\[Cell, Self.origin_r\]\]/);
    assert.match(code, /type_of\(Pointer\(to=self\.item_\d+\.value\(\)\)\)\.origin/);
    assert.doesNotMatch(code, /tsonic_runtime\.arm|\.words|UnionParts|\b(?:armof|takearm|unionarm|loanarm)\b/);
    assert.equal(code.match(/xs\.pop\(\)/g)?.length, 3);
    assert.equal(runOutput(files, "union-fields"), "");
});

test("typed alternatives bridge optional, scalar and borrowed reads", () => {
    const source = `
function expand(x: owned<int32 | null>): int32 | string | null { return move(x); }
function narrow(x: int32 | string | null): int32 | null {
    if (is<string>(x)) return null;
    return x;
}
function both(x: int32 | boolean): int32 | boolean | string { return x; }
function subset(x: int32 | boolean | string): int32 | boolean {
    if (is<string>(x)) return false;
    return x;
}
function size(x: int32[] | string | null): uint32 {
    if (x === null) return 0;
    if (is<string>(x)) return 1;
    return x.count;
}
function through(x: int32[] | null): uint32 { return size(x); }
function maybe(x: int32[] | null): uint32 {
    if (x === null) return 0;
    return x.count;
}
function selected(x: int32[] | string | null): uint32 {
    if (is<string>(x)) return 1;
    return maybe(x);
}
export function main(): void {
    if (narrow(expand(null)) !== null || (narrow(expand(3)) ?? 0) !== 3 || narrow("text") !== null) throw new Error("optional");
    const number = subset(both(9));
    if (!is<int32>(number) || number !== 9) throw new Error("number");
    const flag = subset(both(true));
    if (!is<boolean>(flag) || !flag) throw new Error("flag");
    const a: int32[] = [1, 2, 3];
    if (through(a) !== 3 || through(null) !== 0 || selected(a) !== 3 || selected(null) !== 0) throw new Error("loan");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.doesNotMatch(code, /tsonic_runtime\.arm|\.words|UnionParts|\b(?:armof|takearm|unionarm|loanarm)\b/);
    assert.equal(runOutput(files, "alternatives"), "");
});

test("typed union cleanup consumes each explicit field on normal and failing exits", () => {
    const source = `
import { record as note, notes } from "./boundary";
class First {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<First>): void { note(this.n); }
}
class Middle {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Middle>): void { note(this.n); }
}
class Last {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @finish end(this: owned<Last>): void {
        note(this.n);
        if (this.n === 7) throw new Error("ending");
    }
}
function use(x: owned<First | Middle | null>, fail: boolean): void {
    if (fail) throw new Error("body");
}
function extend(x: owned<First | Middle>): First | Middle | null { return move(x); }
function other(x: owned<First | Middle | null>): First | Middle | string | null { return move(x); }
function unwrap(x: owned<First | Middle | null>): First {
    if (is<First>(x)) return move(x);
    throw new Error("type");
}
function consume(x: owned<First>): void {}
function finishLast(x: owned<First | Last>): void {
    if (is<Last>(x)) move(x).end();
}
function check(n: int32): void {
    const events = notes();
    if (events.count !== 1 || events[0] !== n) throw new Error("end count");
}
export function main(): void {
    use(extend(new First(1)), false);
    check(1);
    consume(unwrap(new First(2)));
    check(2);
    use(null, false);
    const empty = other(null);
    if (empty !== null || notes().count !== 0) throw new Error("absence");
    let body = false;
    try { use(new Middle(3), true); } catch (e) { body = e.message === "body"; }
    if (!body) throw new Error("body failure");
    check(3);
    let end = false;
    try { finishLast(new Last(7)); } catch (e) { end = e.message === "ending"; }
    if (!end) throw new Error("end failure");
    check(7);
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /item_\d+: Optional\[First\]/);
    assert.match(code, /item_\d+: Optional\[Last\]/);
    assert.match(code, /deinit_assert_empty\(\)/);
    assert.doesNotMatch(code, /tsonic_runtime\.arm|\.words|UnionParts|\b(?:armof|takearm|unionarm|loanarm)\b/);
    assert.equal(runOutput(files, "planned-alternatives"), "");
});

test("typed union children keep reverse release order through a list", () => {
    const source = `
import { record as note, notes } from "./boundary";
class Branch {
    id: int32;
    children: (Branch | string | null)[];
    constructor(id: int32, children: owned<(Branch | string | null)[]>) {
        this.id = id;
        this.children = move(children);
    }
    @drop end(this: mut<Branch>): void { note(this.id); }
}
function visit(root: owned<Branch | string | null>): void {
    if (!is<Branch>(root) || root.id !== 1) throw new Error("root");
}
export function main(): void {
    visit(new Branch(1, [new Branch(2, []), null, "text", new Branch(3, [new Branch(4, [])])]));
    const events = notes();
    if (events.count !== 4 || events[0] !== 1 || events[1] !== 3 ||
        events[2] !== 4 || events[3] !== 2) throw new Error("order");
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /item_\d+: Optional\[Branch\]/);
    assert.doesNotMatch(code, /tsonic_runtime\.arm|\.words|UnionParts|\b(?:deferarm|droparm|unionarm)\b/);
    assert.equal(runOutput(files, "union-children"), "");
});

test("recursive union owners stay in typed stacks through a branching release", () => {
    const source = `
import { record as note, notes } from "./boundary";
@reference
class Node {
    fields: Fields;
    constructor(id: int32, left: owned<Node | string | null>, right: owned<Node | string | null>) {
        this.fields = new Fields(id, move(left), move(right));
    }
}
class Fields {
    id: int32;
    left: Node | string | null;
    right: Node | string | null;
    constructor(id: int32, left: owned<Node | string | null>, right: owned<Node | string | null>) {
        this.id = id;
        this.left = move(left);
        this.right = move(right);
    }
    @drop end(this: mut<Fields>): void { note(this.id); }
}
function takeNode(x: owned<Node | string | null>): Node {
    if (is<Node>(x)) return move(x);
    throw new Error("not a node");
}
function root(x: Node | string | null): int32 {
    if (is<Node>(x)) return x.fields.id;
    return 0;
}
function consume(x: owned<Node>): void {
    if (root(x.fields.right) !== 3 || root(x.fields.left) !== 2) throw new Error("loan");
}
function chain(): void {
    let item: Node | string | null = null;
    for (let i: int32 = 0; i < 32768; i += 1) {
        item = new Node(i, move(item), null);
    }
}
export function main(): void {
    const tree: Node | string | null = new Node(1, new Node(2, "leaf", null),
        new Node(3, new Node(4, null, null), "leaf"));
    if (root(tree) !== 1) throw new Error("root");
    consume(takeNode(move(tree)));
    const events = notes();
    if (events.count !== 4 || events[0] !== 1 || events[1] !== 3 ||
        events[2] !== 4 || events[3] !== 2) throw new Error("order");
    chain();
    const trace = notes();
    if (trace.count !== 32768) throw new Error("depth");
    for (let i: uint32 = 0; i < trace.count; i += 1) {
        if (trace[i] !== 32767 - int32(i)) throw new Error("chain order");
    }
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /Optional\[OwnedPointer\[Node\]\]/);
    assert.match(code, /List\[Optional\[Node\]\]/);
    assert.match(code, /def root\(var x: \w+Read\[/);
    assert.doesNotMatch(
        code,
        /tsonic_runtime\.arm|\.words|UnionParts|\b(?:addressof|placeat|stepbox|unionarm|deferarm|Box|Releases)\b/,
    );
    assert.equal(runOutput(files, "pending-owners"), "");
});

test("native shared owners and weak observers agree on the last owner", () => {
    const source = `
class Item {
    readonly text: string;
    constructor(text: owned<string>) { this.text = move(text); }
}
function read(x: Shared<Item>): string { return copy(x.value.text); }
function observe(x: Shared<Item>): Weak<Item> { return x.weak(); }
function acquire(w: Weak<Item>): Shared<Item> | null { return w.upgrade(); }
function release(x: owned<Shared<Item>>): void {}
function retired(): Weak<string> {
    const local = new Shared<string>("live");
    return local.weak();
}
export function main(): void {
    const first = new Shared<Item>(new Item("hello"));
    const second = copy(first);
    const weak = observe(first);
    const other = copy(weak);
    release(move(first));
    if (read(second) !== "hello") throw new Error("copy");
    const last = acquire(other);
    if (last === null) throw new Error("early end");
    release(move(second));
    if (read(last) !== "hello") throw new Error("upgrade");
    release(move(last));
    if (acquire(weak) !== null || acquire(other) !== null) throw new Error("resurrection");
    const stale = retired();
    if (stale.upgrade() !== null) throw new Error("returned observer");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /ArcPointer\[Item\]/);
    assert.match(code, /WeakPointer\[Item\]\(downgrade=/);
    assert.match(code, /\.ptr\(\)\[\]\.text/);
    assert.match(code, /\.try_upgrade\(\)/);
    assert.doesNotMatch(code, /tsonic_runtime\.shared|\b(?:weakof|upgradeweak|sharedvalue|Counted|releaseshared)\b/);
    assert.equal(runOutput(files, "arc-observers"), "");
});

test("native shared release calls the explicit end on the last owner", () => {
    const source = `
class Item {
    state: Shared<Atomic<int32>>;
    constructor(state: Shared<Atomic<int32>>) { this.state = copy(state); }
    @drop close(this: mut<Item>): void {
        const n = this.state.value.load();
        this.state.value.store(n + 1);
    }
}
function end(item: owned<Shared<Item>>): void {}
export function main(): void {
    const count = new Shared<Atomic<int32>>(new Atomic<int32>(0));
    const original = new Shared<Item>(new Item(count));
    const observer = original.weak();
    const other = copy(original);
    const last = observer.upgrade();
    if (last === null) throw new Error("lost item");
    end(move(original));
    end(move(other));
    if (count.value.load() !== 0) throw new Error("too soon");
    end(move(last));
    if (count.value.load() !== 1) throw new Error("drop count");
    if (observer.upgrade() !== null) throw new Error("survived");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /ArcPointer\[Item\]/);
    assert.match(code, /\.deinit_with\(Item\.release\)/);
    assert.doesNotMatch(code, /tsonic_runtime\.shared|\b(?:weakof|upgradeweak|sharedvalue|Counted|releaseshared)\b/);
    assert.equal(runOutput(files, "arc-last"), "");
});

test("weak upgrade stops before the last shared owner reports a failed end", () => {
    const source = `
import { record as note, notes } from "./boundary";
import { later as tick } from "./turn";
async function bad(): Task<void> {
    try { await tick(); } finally { throw new Error("close"); }
}
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop close(this: mut<Item>): void {
        note(this.id);
        if (this.id === 42) { const t = bad(); }
    }
}
function end(item: owned<Shared<Item>>): void {}
export function main(): void {
    const initial = new Shared<Item>(new Item(42));
    const copyOfOwner = copy(initial);
    const weak = initial.weak();
    const other = copy(weak);
    const last = other.upgrade();
    if (last === null) throw new Error("lost item");
    end(move(initial));
    end(move(copyOfOwner));
    if (last.value.id !== 42) throw new Error("bad item");
    let failed = false;
    try { end(move(last)); }
    catch (e) {
        if (e.message !== "close") throw move(e);
        failed = true;
    }
    if (!failed) throw new Error("missing failure");
    if (weak.upgrade() !== null || other.upgrade() !== null) throw new Error("survived");
    const events = notes();
    if (events.count !== 1 || events[0] !== 42) throw new Error("end count");
}
`;
    const { files } = projectsOf({ source, boundary: true, turn: true }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /ArcPointer\[SharedCell_\d+\]/);
    assert.match(code, /\.compare_exchange\(expected, desired\)/);
    assert.match(code, /\.fetch_sub\(1\) == 1/);
    assert.doesNotMatch(
        code,
        /tsonic_runtime\.shared|\b(?:weakof|upgradeweak|sharedvalue|Counted|releaseshared|stepshared|startshared)\b/,
    );
    assert.equal(runOutput([...files, { path: "support.mojo", text: turnSupport }], "arc-failure"), "");
});

for (const captures of [false, true]) {
    test(`shared cells carry the origins of a stored callback into enclosing records (captures ${captures})`, () => {
        const source = `
class Job {
    run: () => int32;
    constructor(run: owned<() => int32>) { this.run = move(run); }
}
class Queue {
    job: Shared<Job>;
    constructor(job: owned<Shared<Job>>) { this.job = move(job); }
}
function take(job: owned<Queue>): void {
    const observer = job.job.weak();
    const last = observer.upgrade();
    if (last === null || last.value.run() !== 41) throw new Error("callback");
}
export function main(): void {

    ${captures ? "const answer: int32 = 41;" : ""}
    const job = new Shared<Job>(new Job(${captures ? "move((): int32 => answer)" : "() => 41"}));
    const weak = job.weak();
    take(new Queue(move(job)));
    if (weak.upgrade() !== null) throw new Error("expired");
}
`;
        const { files } = projectsOf({ source }).projects[0];
        const code = files.map(f => f.text).join("\n");
        const check = captures ? assert.match : assert.doesNotMatch;
        check(code, /struct SharedCell_\d+\[origin_r:/);
        check(code, /struct SharedOwner_\d+\[origin_r:/);
        assert.equal(runOutput(files, "arc-callback"), "");
    });
}

test("a direct loan across a pending turn keeps its owner and the evaluated position", () => {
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
    const { files } = projectsOf({ source, turn: true }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.doesNotMatch(code, /Keep\[(?:Mutable)?Pointer\[Pair/);
    assert.match(code, /frame\.row\.at\(\)\.pair\.value/);
    assert.match(code, /frame\.rows\.at\(\)\[Int\(frame\.\w+\.at\(\)\)\]\.value/);
    assert.equal(runOutput([...files, { path: "support.mojo", text: turnSupport }], "frame-place"), "");
});

test("a returned loan carries the selected position through a pending turn", () => {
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
    if (tags.count !== 4 || tags[0] !== 2 || tags[1] !== 1 || tags[2] !== 2 || tags[3] !== 1) throw new Error("evaluation");
}
`;
    const { files } = projectsOf({ source, boundary: true, turn: true }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /def choose_position\(.*\) raises Failure -> UInt32:/);
    assert.match(code, /def choose\(.*\) raises Failure -> Pointer\[Sample/);
    assert.match(code, /var item: Keep\[UInt32\]/);
    assert.match(code, /frame\.item\.fill\(choose_position\(/);
    assert.match(code, /frame\.rows\.at\(\)\[Int\(frame\.item\.at\(\)\)\]\.value/);
    assert.doesNotMatch(code, /Keep\[Pointer\[Sample/);
    assert.equal(runOutput([...files, { path: "support.mojo", text: turnSupport }], "returned-place"), "");
});

test("a returned loan crosses two forwarding calls that reorder inputs", () => {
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
    const { files } = projectsOf({ source, turn: true }).projects[0];
    const code = files.map(f => f.text).join("\n");
    for (const name of ["relay", "forward", "pick"]) {
        assert.match(code, new RegExp(`def ${name}_position\\(.*\\) raises Failure -> UInt32:`));
    }
    assert.match(code, /frame\.item\.fill\(relay_position\(/);
    assert.doesNotMatch(code, /Keep\[Pointer\[Pair/);
    assert.equal(runOutput([...files, { path: "support.mojo", text: turnSupport }], "forwarded-place"), "");
});

test("a later failing cleanup discards the returned owner once", () => {
    const source = `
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
    if (ok.count !== 4 || ok[0] !== 1 || ok[1] !== 2 || ok[2] !== 4 || ok[3] !== 3) throw new Error("success");
    let caught = false;
    try { consume(true); } catch (error) { caught = error.message === "outer"; }
    const failed = notes();
    if (!caught || failed.count !== 3 || failed[0] !== 1 || failed[1] !== 2 || failed[2] !== 3) throw new Error("failure");
}
`;
    const { files } = projectsOf({ source, boundary: true, turn: true }).projects[0];
    assert.equal(runOutput([...files, { path: "support.mojo", text: turnSupport }], "lose-late"), "");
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
        if (e.message === "changed" && ys.count === 3 && ys[0] === 5 && ys[1] === 5 && ys[2] === 17) caught += 1;
    }
    let short: int32[] = [6];
    try { stop(short, fail); } catch (e) { if (short.count === 1 && short[0] === 6) caught += 2; }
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

test("UTF-8 positions accept the end and enforce byte boundaries and text ownership", () => {
    const source = `
function check(s: string, equal: string, different: string): void {
    const b = s.at8(5);
    const end = s.at8(6);
    if (b === null || end === null) throw new Error("boundaries");
    if (s.offset8(b) !== 5 || s.offset16(b) !== 3 || s.slice(b) !== "b") throw new Error("b");
    if (s.offset8(end) !== 6 || end !== s.end || equal.offset8(b) !== 5) throw new Error("end");
    const first = s.at8(0);
    if (first === null || first !== s.start || s.at8(1) === null) throw new Error("start");
    if (s.at8(2) !== null || s.at8(3) !== null || s.at8(4) !== null) throw new Error("continuation");
    if (s.at8(7) !== null || s.at8(4294967295) !== null) throw new Error("outside");
    try { const value = different.offset8(end); }
    catch (e) { return; }
    throw new Error("foreign");
}
export function main(): void { check("a😀b", "a😀" + "b", "a😀c"); }
`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.match(entry, /\.is_codepoint_boundary\(/);
    assert.doesNotMatch(entry, /textbytes\(/);
    assert.equal(runOutput(files, "byte-positions"), "");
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
