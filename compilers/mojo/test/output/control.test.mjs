import { emitInstalled, generated, buildInstalled } from "../command/installed.mjs";
import { limited } from "../support/build.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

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
    const source = `import { Sequence } from "lang:sequences";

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
    assert.match(entry, /struct ScoreFrame\(Suspended\):/);
    // The child has no frame. The parent holds its input and the outstanding child task.
    assert.match(
        entry,
        /comptime Executor = Executor\n    var base: Base\[Int32\]\n    var n_2: Int32\n    var first: Keep\[Task\[Int32\]\]\n\n/,
    );
    assert.doesNotMatch(entry, /SeedFrame|Frame\[/);
    assert.match(entry, /struct GenerateFrame\(Stepped\):/);
    assert.match(entry, /var values: Keep\[List\[Int32\]\]/);
    assert.doesNotMatch(entry, /Keep\[Pointer\[List\[Int32\]/);
    const out = runOutput(
        files,
        "frame-fields",
        `from tsonic_program.app.entry import collect

def main():
    try:
        print(collect(17))
    except failure:
        print("failed")
`,
    );
    assert.equal(out, "19\n");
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
    assert.match(entry, /ref p = xs\[i\]/);
    assert.match(entry, /ref x = a/);
    assert.match(entry, /ref x = xs\[i\]/);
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
    assert.match(code, /def pair\(mut a: Int32, mut b: Int32\)/);
    assert.match(code, /def fail\(mut a: Int32, mut b: Int32, mut n: Int32\)/);
    // One body of each function serves elements and locals, and no element is written back.
    assert.equal(code.match(/def (?:pair|fail)\w*\(/g).length, 2);
    // Mojo cannot tell two elements of one list apart. One of them is lent first, and nothing else needs a pointer.
    assert.equal(code.match(/ref a = xs\[UInt32\(0\)\]/g).length, 3);
    const lent =
        /var pointer(?:_\d+)?: Pointer\[Int32, MutUnsafeAnyOrigin\] = lendmut\((?:(?:xs|array)\[UInt32\(\d\)\]|item_\d+|x|a)\)/g;
    assert.equal(code.match(lent).length, 5);
    assert.doesNotMatch(code.replace(lent, ""), /Pointer\[|UnsafeAnyOrigin|\bxs\[[^\]]+\] = /);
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
    assert.doesNotMatch(code, /\.words|\.tag|Pointer\[|Unsafe/);
    assert.equal(runOutput(files, "scalar-union"), "");
});

test("the native call result spans both handlers and each path ends both owners once", () => {
    const source = `import { drop } from "lang:classes";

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
    if (log.len() !== 2 || log[0] !== 2 || log[1] !== 1) throw new Error("order");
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
    const calculate = code.split("def calculate(")[1].split("\ndef ")[0];
    assert.match(calculate, /= apply\(/);
    assert.doesNotMatch(calculate, /Keep\[|Optional\[/);
    assert.equal(runOutput(files, "private-handler"), "");
});

test("an ordered chain of conditions stays a native chain of conditions", () => {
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
    assert.match(body("choose"), /if 1 == n:[\s\S]*elif n == 2:[\s\S]*else:\s+count \+= 1/);
    assert.match(body("assigned"), /if n == 1:[\s\S]*elif n == 2:[\s\S]*else:/);
    assert.doesNotMatch(code, /match /);
    assert.equal(runOutput(files, "ordered-cases"), "");
});

test("an index alternative keeps its extent beside another index and its native number", async () => {
    const source = `import { Index } from "common:index";

export type Index_2 = boolean | int32;
type Both = Index<2> | Index<4> | uint32 | null;
export function read(x: Both): int32 {
    if (x === null) return 0;
    if (is<Index<2>>(x)) {
        const xs: int32[2] = [10, 11];
        return x.of(xs);
    }
    if (is<Index<4>>(x)) {
        const ys: int32[4] = [20, 21, 22, 23];
        return x.of(ys);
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
    if (read(pair(a)) !== 11 || read(pair(b)) !== 21) throw new Error("pair");
    if (!is<Index<2>>(back(widen(a))) || !flag(true)) throw new Error("back");
}
`;
    const input = { "main.ts": source };
    const app = await emitInstalled("index-alternatives", input);
    const home = "tsonic_program/tsonic/common/index";
    const client = generated(app);
    const definitions = generated(app, home);
    const types = generated(app, "tsonic_types");
    // Index_2 owns Index2 here. The two closed imports must keep distinct local bindings.
    assert.match(client, /^struct Index2\(/m);
    const imports = client.match(/^from tsonic_program\.tsonic\.common\.index import (.*)$/m)?.[1];
    assert.ok(imports);
    const locals = new Set();
    for (const name of ["Index2", "Index4"]) {
        assert.equal(definitions.split("struct " + name + "(").length, 2);
        assert.ok(types.includes(".payload.isa[" + name + "]()"));
        const found = imports
            .split(", ")
            .map(item => item.split(" as "))
            .find(([remote]) => remote === name);
        assert.ok(found);
        const local = found[1] ?? name;
        assert.notEqual(local, "Index2");
        assert.ok(client.includes(".payload.isa[" + local + "]()"));
        locals.add(local);
    }
    assert.equal(locals.size, 2);
    assert.doesNotMatch(client + types + definitions, /\.words/);
    const result = limited(await buildInstalled(app, ["-O3"]), []);
    assert.equal(result.code, 0, result.errors);
    assert.equal(result.out, "");
    const library = await emitInstalled("index-library", input, ["read", "flag"]);
    const libraryClient = generated(library);
    const declared = generated(library, home);
    const alternatives = libraryClient.match(/struct Both\(.*\):\s+var payload: Variant\[([^\]]+)\]/);
    assert.ok(alternatives);
    const arms = alternatives[1].split(", ");
    assert.equal(arms.length, 4);
    const wanted = new Set(["UInt32", "NoneType"]);
    for (const extent of ["Index2", "Index4"]) {
        assert.match(declared, new RegExp("struct " + extent + "\\(.*\\):\\s+var at: UInt32"));
        const imported = libraryClient.match(/^from tsonic_program\.tsonic\.common\.index import (.*)$/m);
        assert.ok(imported);
        const found = imported[1]
            .split(", ")
            .map(item => item.split(" as "))
            .find(([remote]) => remote === extent);
        assert.ok(found);
        wanted.add(found[1] ?? found[0]);
    }
    assert.equal(wanted.size, 4);
    assert.deepEqual(new Set(arms), wanted);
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
import { Copy } from "lang:capabilities";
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
    rows.push(new First());
    rows.push(new First());
    if (count !== 1 || rows.len() !== 2 || !first(rows[1]) || first(new Second())) throw new Error("empty");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const entry = files.find(f => f.path.endsWith("/entry.mojo")).text;
    assert.match(entry, /struct First[^:]*:\s+pass/);
    assert.doesNotMatch(entry, /\bnothing\b/);
    assert.equal(runOutput(files, "empty-classes"), "");
});

test("byte ranges check the owning text before order, and UTF-8 decodes own their bytes", async () => {
    const source = `
import { find, slice, start, end, fromBytes } from "common:text";
function ranges(s: string, other: string): void {
    const pos = find(s, "π");
    if (pos === null || slice(s, pos) !== "π🪴" || slice(s, start(s), pos) !== "a") throw new Error("range");
    if (slice(s, end(s)) !== "" || slice(s, pos, pos) !== "") throw new Error("empty");
    if (slice(s, start(other), end(other)) !== s) throw new Error("equal");
    let checked = false;
    const foreign = "another";
    try { const part = slice(s, end(s), start(foreign)); }
    catch (error) { checked = error.message === "The position belongs to another text"; }
    if (!checked) throw new Error("foreign");
    try { const part = slice(s, end(s), start(s)); }
    catch (error) { if (error.message === "The end is before the start") return; }
    throw new Error("order");
}
function decode(bytes: mut<uint8[]>): void {
    const result = fromBytes(bytes);
    bytes[0] = 65;
    if (result === null || result !== "π") throw new Error("copy");
    if (fromBytes(bytes.slice(1)) !== null) throw new Error("continuation");
    const empty = fromBytes(bytes.slice(2));
    if (empty === null || empty !== "") throw new Error("empty");
}
export function main(): void {
    ranges("aπ🪴", "aπ🪴");
    let bytes: uint8[] = [207, 128];
    decode(bytes);
}
`;
    const app = await emitInstalled("text-range", { "main.ts": source });
    const entry = generated(app);
    assert.equal(entry.match(/from_bytes\(/g)?.length, 3, entry);
    assert.doesNotMatch(entry, /unsafe_from_utf8|import (?:sliceto|slicefrom|textfrombytes)\b/);
    const result = limited(await buildInstalled(app, ["-O3"]), []);
    assert.equal(result.code, 0, result.errors);
    assert.equal(result.out, "");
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
export function count(x: Slice<int32>): uint32 { return x.len(); }
`;
    const entry = `
import { type Source, number, word, count } from "./helpers.js";
import { Copy } from "lang:capabilities";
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
    assert.match(code, /def count\(x: Span\[Int32, ImmUnsafeAnyOrigin\]\) -> UInt32:/);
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
    assert.match(code, /item_cell: Optional\[Cell\]/);
    assert.match(code, /payload: Variant\[[^\n]*Pointer\[Cell, Self\.origin_r\]/);
    assert.doesNotMatch(code, /item_cell: Optional\[Pointer/);
    assert.match(code, /type_of\(Pointer\(to=self\.item_cell\.value\(\)\)\)\.origin/);
    assert.doesNotMatch(code, /\.words|UnionParts|\b(?:armof|takearm|unionarm|loanarm)\b/);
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
    return x.len();
}
function through(x: int32[] | null): uint32 { return size(x); }
function maybe(x: int32[] | null): uint32 {
    if (x === null) return 0;
    return x.len();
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
    assert.doesNotMatch(code, /UnsafeAnyOrigin|\.words|UnionParts|\b(?:armof|takearm|unionarm|loanarm)\b/);
    assert.match(code, /def through\(x: Optional\[Pointer\[List\[Int32\], _\]\]\)/);
    assert.equal(runOutput(files, "alternatives"), "");
});

test("typed union cleanup consumes each explicit field on normal and failing exits", () => {
    const source = `import { drop, finish } from "lang:classes";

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
    if (events.len() !== 1 || events[0] !== n) throw new Error("end count");
}
export function main(): void {
    use(extend(new First(1)), false);
    check(1);
    consume(unwrap(new First(2)));
    check(2);
    use(null, false);
    const empty = other(null);
    if (empty !== null || notes().len() !== 0) throw new Error("absence");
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
    assert.match(code, /item_first: Optional\[First\]/);
    assert.match(code, /item_last: Optional\[Last\]/);
    assert.match(code, /deinit_assert_empty\(\)/);
    assert.doesNotMatch(code, /\.words|UnionParts|\b(?:armof|takearm|unionarm|loanarm)\b/);
    assert.equal(runOutput(files, "planned-alternatives"), "");
});

test("typed union children keep reverse release order through a list", () => {
    const source = `import { drop } from "lang:classes";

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
    if (events.len() !== 4 || events[0] !== 1 || events[1] !== 3 ||
        events[2] !== 4 || events[3] !== 2) throw new Error("order");
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /item_branch: Optional\[Branch\]/);
    assert.doesNotMatch(code, /\.words|UnionParts|\b(?:deferarm|droparm|unionarm)\b/);
    assert.equal(runOutput(files, "union-children"), "");
});

test("recursive union owners stay in typed stacks through a branching release", () => {
    const source = `import { reference, drop } from "lang:classes";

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
    if (events.len() !== 4 || events[0] !== 1 || events[1] !== 3 ||
        events[2] !== 4 || events[3] !== 2) throw new Error("order");
    chain();
    const trace = notes();
    if (trace.len() !== 32768) throw new Error("depth");
    for (let i: uint32 = 0; i < trace.len(); i += 1) {
        if (trace[i] !== 32767 - int32(i)) throw new Error("chain order");
    }
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.map(f => f.text).join("\n");
    assert.match(code, /Optional\[OwnedPointer\[Node\]\]/);
    assert.match(code, /List\[Optional\[Node\]\]/);
    assert.match(code, /def root\(x: NodeOrAbsenceOrString\) -> Int32:/);
    assert.match(code, /x\.item_node\.value\(\)\[\]\.fields\.id/);
    assert.match(code, /root\(tree\.at\(\)\)/);
    assert.doesNotMatch(code, /root\([^\n]*\.lent\(\)/);
    assert.doesNotMatch(code, /\.words|UnionParts|\b(?:addressof|placeat|stepbox|unionarm|deferarm|Box|Releases)\b/);
    assert.equal(runOutput(files, "pending-owners"), "");
});

// A wider join must convert the present arm even when only the fallback
// carries the destination tag in the source program.
test("coalescing preserves a present class, an alternate class and absence", () => {
    const { files } = projectsOf({
        library: true,
        source: `
class A { n: int32; constructor(n: int32) { this.n = n; } }
class B { n: int32; constructor(n: int32) { this.n = n; } }
function first(on: boolean): A | null { return on ? new A(3) : null; }
function second(on: boolean): A | B | null { return on ? new B(7) : null; }
function read(x: A | B | null): int32 {
    if (is<A>(x)) return x.n;
    if (is<B>(x)) return x.n * 10;
    return -1;
}
export function pick(on: boolean, fallback: boolean): int32 {
    const chosen = first(on) ?? second(fallback);
    return read(chosen);
}
export function either(on: boolean): int32 { return read(first(on) ?? new B(8)); }
export function branch(on: boolean): int32 { return read(on ? new A(4) : new B(9)); }
`,
    }).projects[0];
    const out = runOutput(
        files,
        "coalescing",
        `from tsonic_program.app.entry import pick, either, branch

def main():
    print(pick(True, False), pick(False, True), pick(False, False))
    print(either(True), either(False))
    print(branch(True), branch(False))
`,
    );
    assert.equal(out, "3 70 -1\n3 80\n4 90\n");
});

test("coalescing preserves exactly one end for the chosen Mark", () => {
    const source = `
import { record as note, notes } from "./boundary";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Mark>): void { note(this.n); }
}
function maybe(on: boolean): Mark | null {
    if (on) return new Mark(1);
    return null;
}
function pick(on: boolean): int32 {
    const chosen = maybe(on) ?? new Mark(2);
    return chosen.n;
}
function check(on: boolean, expected: int32): void {
    const n = pick(on);
    const ended = notes();
    if (n !== expected || ended.len() !== 1 || ended[0] !== expected) throw new Error("wrong end");
}
export function main(): void {
    check(true, 1);
    check(false, 2);
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    assert.equal(runOutput(files, "coalescing-mark"), "");
});

test("clear follows the replacement failure after publishing an empty list", () => {
    const source = `
import { record, notes, started } from "./boundary";
function* child(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("child"); }
}
class Item {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Item>): void {
        record(this.n);
        if (this.n === 2) { const items = started(child()); }
    }
}
function clear(us: mut<Item[]>): void {
    const live = new Item(3);
    us.clear();
    record(4);
}
export function main(): void {
    let xs: Item[] = [new Item(1), new Item(2)];
    try { clear(xs); } catch (e) { if (e.message === "child") record(5); }
    const log = notes();
    if (xs.len() !== 0 || log.len() !== 4 || log[0] !== 2 || log[1] !== 1 ||
        log[2] !== 3 || log[3] !== 5) throw new Error("wrong cleanup");
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    assert.equal(runOutput(files, "clear-failure"), "");
});

test("a failed replacement displaces exactly the selected pending result", () => {
    const source = `
import { record, notes, started } from "./boundary";
function* child(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("old"); }
}
class Job {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Job>): void {
        record(this.id);
        if (this.id === 3) { const items = started(child()); }
    }
}
function choose(first: boolean, a: owned<Job>, b: owned<Job>): Job {
    let x = new Job(3);
    try {
        if (first) return move(a);
        return move(b);
    } finally { x = new Job(4); }
}
export function main(): void {
    try { const result = choose(false, new Job(1), new Job(2)); }
    catch (e) { if (e.message === "old") record(5); }
    const log = notes();
    if (log.len() !== 5 || log[0] !== 3 || log[1] !== 2 || log[2] !== 4 ||
        log[3] !== 1 || log[4] !== 5) throw new Error("wrong displacement");
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    assert.equal(runOutput(files, "pending-displacement"), "");
});

test("a later native preparation cannot pass the first call or its failure", () => {
    const source = `
import { record, notes } from "./boundary";
class Row { path: string; constructor(path: owned<string>) { this.path = move(path); } }
function shown(path: string, fail: boolean): string {
    if (path === "a") { record(1); if (fail) throw new Error("first"); return "A"; }
    record(2);
    if (fail) throw new Error("second");
    return "B";
}
function both(a: string, b: string): string { return \`\${a}\${b}\`; }
function render(path: string, other: Row, first: boolean, second: boolean): string {
    return \`Both \${shown(path, first)} and \${shown(other.path, second)}\`;
}
function check(two: boolean): void {
    const events = notes();
    let expected: uint32 = 1;
    if (two) expected = 2;
    if (events.len() !== expected || events[0] !== 1 || (two && events[1] !== 2)) throw new Error("order");
}
export function main(): void {
    const row = new Row("b");
    const path = "a";
    if (render(path, row, false, false) !== "Both A and B") throw new Error("text");
    check(true);
    try { render(path, row, true, true); throw new Error("not thrown"); }
    catch (e) { if (e.message !== "first") throw move(e); }
    check(false);
    try { render(path, row, false, true); throw new Error("not thrown"); }
    catch (e) { if (e.message !== "second") throw move(e); }
    check(true);
    if (both(shown(path, false), shown(row.path, false)) !== "AB") throw new Error("call");
    check(true);
    const names: string[] = [shown(path, false), shown(row.path, false)];
    if (names[0] !== "A" || names[1] !== "B") throw new Error("list");
    check(true);
    if (shown(path, false) === shown(row.path, false)) throw new Error("compare");
    check(true);
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    assert.equal(runOutput(files, "native-order"), "");
});
