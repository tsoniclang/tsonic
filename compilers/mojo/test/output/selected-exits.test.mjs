import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryCheck } from "../support/build.mjs";
import test from "node:test";
import { engine, runAll } from "../support/adapter.mjs";
import { projectsOf } from "../support/emission.mjs";
import { runOutput } from "../support/output.mjs";

const mark = `
import { record as note, notes } from "./boundary";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Mark>): void { note(this.n); }
}
`;

function check(name, source) {
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    assert.equal(runOutput(files, name), "");
}

test("a move into a wider alternative vacates the original guarded home", () => {
    check(
        "widen-move",
        mark +
            `
function choose(transfer: boolean): Mark | null {
    const b = new Mark(1);
    if (transfer) return move(b);
    return null;
}
function take(transfer: boolean): void {
    const result = choose(transfer);
    if (result !== null) note(2);
}
export function main(): void {
    take(true);
    take(false);
    const log = notes();
    if (log.len() !== 3 || log[0] !== 2 || log[1] !== 1 || log[2] !== 1) throw new Error("guard");
}
`,
    );
});

test("a switch after narrowing still selects the original arm", () => {
    check(
        "narrow-switch",
        `
function select(x: int32 | string | null): int32 {
    if (x === null) return 0;
    switch (x) {
        case is<int32>: return 1;
        case is<string>: return 2;
    }
}
export function main(): void {
    if (select(null) !== 0 || select(3) !== 1 || select("s") !== 2) throw new Error("wrong arm");
}
`,
    );
});

test("local cleanup at finalizer completion preserves the pending exit", () => {
    check(
        "carry-exit",
        mark +
            `
function choose(early: boolean): int32 {
    try {
        try { if (early) return 7; }
        finally { const local = new Mark(1); }
        note(2);
        return 8;
    } finally { note(3); }
}
export function main(): void {
    if (choose(true) !== 7 || choose(false) !== 8) throw new Error("return");
    const log = notes();
    if (log.len() !== 5 || log[0] !== 1 || log[1] !== 3 ||
        log[2] !== 1 || log[3] !== 2 || log[4] !== 3) throw new Error("selector");
}
`,
    );
});

test("a failed request cleans its live scope before entering the handler", () => {
    check(
        "failed-next",
        mark +
            `
function* values(): Sequence<int32> {
    yield 1;
    throw new Error("request");
}
export function main(): void {
    try {
        const local = new Mark(2);
        for (const value of values()) note(value);
        note(4);
    } catch (e) { if (e.message === "request") note(3); }
    const log = notes();
    if (log.len() !== 3 || log[0] !== 1 || log[1] !== 2 || log[2] !== 3) throw new Error("request order");
}
`,
    );
});

test("an outer end failure bypasses the exited inner catch", () => {
    check(
        "end-between",
        `
import { record as note, notes, started } from "./boundary";
function* pending(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("closed"); }
}
function leave(): int32 {
    try {
        const child = started(pending());
        try { return 8; }
        catch { note(1); return 9; }
    } finally { note(2); }
}
export function main(): void {
    try { note(leave()); }
    catch (e) { if (e.message === "closed") note(3); }
    const log = notes();
    if (log.len() !== 2 || log[0] !== 2 || log[1] !== 3) throw new Error("catch");
}
`,
    );
});

test("an early break gives the selected producer end its own failure route", () => {
    check(
        "break-next",
        mark +
            `
function* values(): Sequence<int32> {
    try { yield 1; } finally { note(2); throw new Error("close"); }
}
export function main(): void {
    try {
        const local = new Mark(3);
        for (const value of values()) {
            note(value);
            if (value === 1) break;
        }
        note(5);
    } catch (e) { if (e.message === "close") note(4); }
    const log = notes();
    if (log.len() !== 4 || log[0] !== 1 || log[1] !== 2 ||
        log[2] !== 3 || log[3] !== 4) throw new Error("break order");
}
`,
    );
});

test("an empty break still takes the selected left edge", () => {
    check(
        "empty-break",
        `
function count(stop: int32): int32 {
    let n: int32 = 0;
    while (n < 5) {
        if (n === stop) break;
        n += 1;
    }
    return n;
}
export function main(): void {
    if (count(2) !== 2 || count(6) !== 5) throw new Error("break");
}`,
    );
});

test("nested choices install only the value of the selected arm", () => {
    check(
        "nested-installs",
        mark +
            `
function make(left: boolean, take: boolean, first: owned<Mark | null>): void {
    const result = left && take ? move(first) ?? new Mark(2) : new Mark(3);
    note(result.n + 3);
}
export function main(): void {
    make(true, true, new Mark(1));
    make(true, true, null);
    make(false, true, null);
    const log = notes();
    if (log.len() !== 6 || log[0] !== 4 || log[1] !== 1 || log[2] !== 5 || log[3] !== 2 || log[4] !== 6 || log[5] !== 3) throw new Error("nested");
}`,
    );
});

test("grouped runtime keys join once and skip later alternatives on a hit", () => {
    check(
        "grouped-shapes",
        `
type A = { a: int32 };
type B = { b: int32 };
type C = { c: int32 };
function select(x: A | B | C): int32 {
    switch (x) {
        case has<A>:
        case has<B>: return 5;
        default: return 6;
    }
}
export function main(): void {
    const a: A = { a: 1 };
    const b: B = { b: 2 };
    const c: C = { c: 3 };
    if (select(a) !== 5 || select(b) !== 5 || select(c) !== 6) throw new Error("key");
}
`,
    );
});

test("a discarded call ends its saved result once at observation", () => {
    check(
        "discarded-call",
        mark +
            `
function work(): void {
    let list: Mark[] = [new Mark(1), new Mark(2)];
    list.pop();
    note(9);
}
export function main(): void {
    work();
    const log = notes();
    if (log.len() !== 3 || log[0] !== 2 || log[1] !== 9 || log[2] !== 1) throw new Error("order");
}
`,
    );
});

test("a single failing finalizer call displaces only the selected waiting owner", () => {
    const source =
        mark +
        `
function make(n: int32): Mark {
    if (n === 0) throw new Error("body");
    return new Mark(n);
}
function risky(fail: boolean): void {
    note(8);
    if (fail) throw new Error("end");
}
function choose(n: int32, fail: boolean): Mark {
    try { return make(n); }
    finally { risky(fail); }
}
function run(n: int32, fail: boolean): void {
    try { const item = choose(n, fail); note(7); }
    catch (e) { if (e.message === "body") note(5); else note(6); }
}
export function main(): void {
    run(0, false);
    run(1, false);
    run(0, true);
    run(2, true);
    const log = notes();
    if (log.len() !== 10 || log[0] !== 8 || log[1] !== 5 ||
        log[2] !== 8 || log[3] !== 7 || log[4] !== 1 ||
        log[5] !== 8 || log[6] !== 6 || log[7] !== 8 ||
        log[8] !== 2 || log[9] !== 6) throw new Error("displacement");
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const entry = files.find(file => file.path.endsWith("/entry.mojo")).text;
    const choose = entry.split("def choose(")[1].split("\ndef ")[0];
    assert.equal(choose.match(/\brisky\(/g)?.length, 1);
    assert.equal(runOutput(files, "displace-on-failure"), "");
});

test("a finalizer error displaces either pending result exactly once", () => {
    check(
        "replace-result",
        mark +
            `
class Other {
    @drop end(this: mut<Other>): void { note(2); }
}
function choose(first: boolean) {
    try {
        if (first) return new Mark(1);
        return new Other();
    } finally { throw new Error("replaced"); }
}
export function main(): void {
    let caught: int32 = 0;
    try { choose(true); throw new Error("missed"); }
    catch (error) { if (error.message === "replaced") caught += 1; else throw move(error); }
    try { choose(false); throw new Error("missed"); }
    catch (error) { if (error.message === "replaced") caught += 1; else throw move(error); }
    const log = notes();
    if (caught !== 2 || log.len() !== 2 || log[0] !== 1 || log[1] !== 2) throw new Error("displacement");
}
`,
    );
});

test("a second yield resumes its own arm without repeating the branch test", () => {
    check(
        "resume-arm",
        `
import { record, notes } from "./boundary";
function again(code: uint32): boolean { record(4); return code === 98; }
function* values(s: owned<string>): Sequence<int32> {
    for (const c of s) {
        yield 1;
        if (again(c.code)) yield 2;
        else yield 3;
    }
}
export function main(): void {
    let all: int32 = 0;
    for (const n of values("abé")) {
        if (all > 13121) throw new Error("replayed");
        all = all * 10 + n;
    }
    if (all !== 131213 || notes().len() !== 3) throw new Error("resumption");
}
`,
    );
});

test("an old owner and the bypass arm share the prepared install", () => {
    const source = `
import { record, notes, started } from "./boundary";
function* pending(n: owned<int32>): Sequence<int32> {
    try { yield 1; yield n; }
    finally {
        record(n);
        if (n === 3) throw new Error("old");
    }
}
function change(taken: boolean, n: int32): void {
    let piece = started(pending(n));
    if (taken) { const old = move(piece); }
    record(8);
    piece = started(pending(2));
    for (const v of move(piece)) record(v + 10);
}
export function main(): void {
    change(true, 1);
    change(false, 1);
    try { change(false, 3); }
    catch (e) { if (e.message === "old") record(9); }
    const log = notes();
    if (log.len() !== 12 || log[0] !== 1 || log[1] !== 8 || log[2] !== 12 || log[3] !== 2 ||
        log[4] !== 8 || log[5] !== 1 || log[6] !== 12 || log[7] !== 2 ||
        log[8] !== 8 || log[9] !== 3 || log[10] !== 2 || log[11] !== 9) throw new Error("order");
}
`;
    const { files } = projectsOf({ source, boundary: true }).projects[0];
    const code = files.find(file => file.path === "tsonic_program/app/entry.mojo").text;
    const change = code.split("def change(")[1].split("\ndef ")[0];
    assert.equal(change.match(/\bstarted\(/g)?.length, 2, change);
    assert.equal(runOutput(files, "shared-install"), "");
});

test("a counted pattern distinguishes missing, present null and a failed required read", () => {
    check(
        "staged-parts",
        `
function maybe(): (int32 | null)[] { return [1, null]; }
function one(): int32[] { return [3]; }
function requiredPair(): int32 { const [a, b] = one(); return a + b; }
export function main(): void {
    const [a, b = 4, c = 5] = maybe();
    if (a === null || c === null || a !== 1 || b !== null || c !== 5) throw new Error("default");
    try { requiredPair(); } catch { return; }
    throw new Error("required");
}
`,
    );
});

test("a failed split leaves the whole source for the handler", () => {
    check(
        "split-before-parts",
        `
function splitAt(n: uint32): uint32 {
    let xs: int32[] = [1, 2, 3];
    try {
        let [a, b]: mut<Slice<int32>> = xs.split(n);
        return a.len() * 10 + b.len();
    } catch {
        xs.push(4);
        return xs.len();
    }
}
export function main(): void {
    if (splitAt(3) !== 30 || splitAt(4) !== 4) throw new Error("split");
}
`,
    );
});

test("a void wait and a producer with no executor resume the same stepped loop", async () => {
    const source = `
import { later } from "./turn";
async function pause(): Task<void> { await later(); }
async function next(i: int32): Task<int32> { await pause(); return i + 1; }
async function* digits(): AsyncSequence<int32> { yield 1; yield 2; }
export async function main(): Task<int32> {
    let result: int32 = 0;
    for (let i: int32 = 0; i < 2; i = await next(i)) {
        await pause();
        for await (const n of digits()) result = result * 10 + n;
    }
    return result;
}
`;
    const { found, requests } = await import(
        new URL("../test/cases/comparison/judge.mjs", import.meta.resolve("@tsonic/host/build"))
    );
    const compiler = engine();
    const content = {
        name: "step",
        source,
        ambient: { app: ["lang:all"] },
        turn: true,
        library: true,
        accepted: ["main"],
        calls: [{ call: "main", gives: 1212 }],
    };
    const { project, program, outcome } = found(compiler, content);
    assert.ok(program, JSON.stringify(outcome));
    const calls = requests(content.calls);
    const output = await compiler.emit(project, calls, program);
    assert.equal(output.failed, undefined);
    const [results] = await runAll([{ name: "step", output, calls }]);
    assert.deepEqual(results, [{ gives: 1212 }]);
});

test("a narrowed read selects the original shared field in either arm", () => {
    check(
        "shared-field",
        `
class First { n: int32; constructor() { this.n = 5; } }
class Second { other: boolean; n: int32; constructor() { this.other = true; this.n = 6; } }
function get(value: First | Second): int32 { return value.n; }
function inspect(value: First | Second | null): int32 {
    if (value === null) return -1;
    return get(value);
}
export function main(): void {
    if (inspect(new First()) !== 5 || inspect(new Second()) !== 6 || inspect(null) !== -1)
        throw new Error("shared field");
}
`,
    );
});

test("a packed constructor, store and update preserve adjacent bytes", () => {
    check(
        "packed-header",
        `
import { attr, packed } from "lang:attributes";
import { Plain } from "lang:capabilities";
attr(packed(1));
class Header implements Plain {
    tag: uint8;
    length: uint32;
    constructor(tag: uint8, length: uint32) { this.tag = tag; this.length = length; }
}
export function main(): void {
    let header = new Header(1, 512);
    if (header.length !== 512) throw new Error("constructor");
    header.length = 7;
    header.length = header.length + 5;
    if (header.length !== 12 || header.tag !== 1) throw new Error("store");
}
`,
    );
});

test("a loan over a wait has the same exit balance as real constant setup alone", async () => {
    const { found, requests } = await import(
        new URL("../test/cases/comparison/judge.mjs", import.meta.resolve("@tsonic/host/build"))
    );
    const { joinedResults } = await import("../support/join.mjs");
    const compiler = engine();
    const source = `
import { later } from "./turn";
const fallback = "text";
const suffix = "literal";
export async function run(): Task<string> {
    const first: borrow<string> = fallback;
    const second: borrow<string> = suffix;
    await later();
    return first + ":" + second;
}
`;
    const content = {
        name: "constant",
        source,
        ambient: { app: ["lang:all"] },
        turn: true,
        library: true,
        accepted: ["run"],
        calls: [{ call: "run", gives: "text:literal", evaluation: "CONST03" }],
    };
    const { project, program, outcome } = found(compiler, content);
    assert.ok(program, JSON.stringify(outcome));
    const calls = requests(content.calls);
    const output = await compiler.emit(project, calls, program);
    assert.equal(output.failed, undefined);
    const { answers, refused, lifetime } = await joinedResults([{ name: "constant", ...output, calls }]);
    assert.deepEqual([...refused], []);
    assert.deepEqual(answers, [[{ gives: "text:literal" }]]);
    assert.equal(lifetime.length, 2);
    for (const row of lifetime) {
        assert.equal(row.delta, 0);
        assert.equal(row.exit, row.baseline);
    }
});

test("a stable scalar keeps its name while a read before mutation keeps its value", () => {
    const source = `
function times(a: int32, b: int32): int32 { return a * b; }
function negate(a: int32): int32 { return -a; }
function calculate(n: int32, k: int32): int32 { return n + times(k, k) + negate(k); }
function change(x: mut<int32>): int32 { x = 5; return 3; }
export function main(): void {
    let x: int32 = 1;
    const result = times(x, change(x));
    if (calculate(3, 2) !== 5 || result !== 3 || x !== 5) throw new Error("observation");
}
`;
    const { files } = projectsOf({ source }).projects[0];
    const code = files.find(file => file.path === "tsonic_program/app/entry.mojo").text;
    const calculation = code.split("def calculate(")[1].split("\ndef ")[0];
    assert.match(calculation, /return n \+ times\(k, k\) \+ negate\(k\)/);
    assert.doesNotMatch(calculation, /\bvar t_\d+/);
    assert.equal(runOutput(files, "stable-input"), "");
});

function checkedOwner(name, source) {
    const { files } = projectsOf({ source }).projects[0];
    assert.equal(runOutput(files, name, undefined, [], memoryCheck()), "");
    return files.map(file => file.text).join("\n");
}

const guardedOwner = readFileSync(new URL("loans/moves/owner-beside-a-kept-object.ts", import.meta.url), "utf8");

test("a guarded local initialized once takes its change origin from its initial value", () => {
    const code = checkedOwner("guarded-initial", guardedOwner);
    assert.match(code, /var bodies = Keep\(Bodies\(log\)\)/);
    assert.doesNotMatch(code, /bodies\.fill\(|Bodies\[MutUnsafeAnyOrigin\]/);
    assert.match(code, /bodies\.take\(\)\.release\(\)/);
});

test("a guarded local that is replaced retains its separately declared storage", () => {
    const source = guardedOwner.replace(
        "let bodies = new Bodies(log);",
        "let other = new Log(); let bodies = new Bodies(other); bodies = new Bodies(log);",
    );
    const code = checkedOwner("guarded-replacement", source);
    assert.match(code, /var bodies: Keep\[/);
    assert.match(code, /bodies\.fill\(Bodies\(other\)\)/);
    assert.doesNotMatch(code, /var bodies = Keep\(/);
});

test("a guarded local installed only after a failing operation starts vacant", () => {
    const source =
        guardedOwner
            .slice(0, guardedOwner.indexOf("export function main"))
            .replace(
                "let bodies = new Bodies(log);",
                "let bodies: Bodies; prepare(inspecting); bodies = new Bodies(log);",
            ) +
        `
        function prepare(fail: boolean): void { if (fail) throw new Error("before fill"); }
        export function main(): void {
            if (compile(false) !== 2) throw new Error("success");
            try {
                compile(true);
            } catch (error) {
                if (error.message !== "before fill") throw new Error("failure");
                return;
            }
            throw new Error("missing failure");
        }`;
    const code = checkedOwner("guarded-later-fill", source);
    assert.match(code, /var bodies: Keep\[/);
    assert.match(
        code,
        /prepare\(inspecting\)\s+except failure:\s+rows\.take\(\)\.release\(\)\s+raise failure\^\s+var (\w+) = Bodies\(log\)\s+occupied = True\s+bodies\.fill\(\1\^\)/,
    );
    assert.doesNotMatch(code, /var bodies = Keep\(/);
});

test("a call and an empty arm keep the optional pointer tied to the original argument", () => {
    const code = checkedOwner(
        "conditional-borrow",
        `
        class Note { readonly n: int32; constructor(n: int32) { this.n = n; } }
        function choose(note: Note, present: boolean): borrow<Note | null, note> {
            return present ? note : null;
        }
        function read(note: Note, ask: boolean, present: boolean): int32 {
            const part: borrow<Note | null> = ask ? choose(note, present) : null;
            if (part === null) return 0;
            return part.n;
        }
        export function main(): void {
            const note = new Note(23);
            if (read(note, true, true) !== 23 || read(note, true, false) !== 0 || read(note, false, true) !== 0) throw new Error("choice");
        }
    `,
    );
    assert.doesNotMatch(code, /Pointer\[Note, ImmUnsafeAnyOrigin\]/);
});

test("a read interface keeps the receiver and the loan in the receiver", () => {
    const code = checkedOwner(
        "read-through-interface",
        `
        class Note { readonly n: int32; constructor(n: int32) { this.n = n; } }
        interface Numbered { number(): int32; }
        class Page implements Numbered {
            readonly note: borrow<Note, note>;
            constructor(note: Note) { this.note = note; }
            number(): int32 { return this.note.n; }
        }
        function read(value: Numbered): int32 { return value.number(); }
        export function main(): void {
            const note = new Note(22);
            const page = new Page(note);
            if (read(page) !== 22 || note.n !== 22) throw new Error("page");
        }
    `,
    );
    assert.doesNotMatch(code, /(?:Page|Numbered)\[ImmUnsafeAnyOrigin/);
});

test("a returned optional record keeps its input through the branch that builds it", () => {
    const source = readFileSync(new URL("loans/values/owned-results-with-loans.ts", import.meta.url), "utf8");
    const code = checkedOwner("retained-row", source);
    assert.doesNotMatch(code, /Optional\[Row\[[^\n]*ImmUnsafeAnyOrigin/);
    assert.match(code, /Optional\[Row\[[^\n]*origin_of\(this\)/);
});

test("an optional interface view carries each change through its conversion", () => {
    const source = readFileSync(new URL("loans/objects/interface-over-changers.ts", import.meta.url), "utf8");
    const code = checkedOwner("optional-interface", source);
    assert.doesNotMatch(code, /Optional\[Facts\[[^\n]*(?:Mut|Imm)UnsafeAnyOrigin/);
    assert.match(code, /Optional\[Facts\[[^\n]*type_of\(closed\)/);
});

test("a borrowed interface method returns a loan of the subject", () => {
    const code = checkedOwner(
        "interface-receiver-result",
        `
        class Item { readonly n: int32; constructor(n: int32) { this.n = n; } }
        interface Reader { item(): borrow<Item, this>; }
        class Box implements Reader {
            private readonly data: Item;
            constructor(n: int32) { this.data = new Item(n); }
            item(): borrow<Item, this> { return this.data; }
        }
        function get(reader: Reader): int32 { return reader.item().n; }
        export function main(): void {
            const box = new Box(42);
            if (get(box) !== 42) throw new Error("reader");
        }
    `,
    );
    assert.doesNotMatch(code, /Pointer\[Item, ImmUnsafeAnyOrigin\]/);
    assert.match(code, /Pointer\[Item, Self\.origin_r\]/);
});

test("a returned structural record borrows the input inside an optional", () => {
    const code = checkedOwner(
        "entry-loans",
        `
        type Pair<T> = { key: borrow<string>; value: borrow<T> };
        class Source<T> {
            readonly key: string;
            readonly value: T;
            constructor(key: string, value: owned<T>) { this.key = key; this.value = move(value); }
        }
        function pair<T>(source: Source<T>, present: boolean): origins<Pair<T> | null, source> {
            if (!present) return null;
            return { key: source.key, value: source.value };
        }
        export function main(): void {
            const source = new Source<string>("first", "second");
            const result = pair(source, true);
            if (result === null || result.key !== "first" || result.value !== "second" || pair(source, false) !== null) throw new Error("pair");
        }
    `,
    );
    assert.doesNotMatch(code, /(?:Pair|lendany)\[[^\n]*ImmUnsafeAnyOrigin/);
    assert.match(code, /Optional\[Pair\[[^\n]*origin_of\(source\)/);
});

test("choosing a saved optional read uses its payload origin without reading an empty value", () => {
    const source = readFileSync(new URL("loans/values/optional-loan-beside-a-local.ts", import.meta.url), "utf8");
    const code = checkedOwner("saved-optional-read", source);
    assert.doesNotMatch(code, /Pointer\[State, ImmUnsafeAnyOrigin\]/);
});

test("an inner constructor and an interface view both lend to the outer record", () => {
    const code = checkedOwner(
        "supplied-view",
        `
        interface Count { read(): int32; }
        class NumberRow implements Count {
            readonly n: int32;
            constructor(n: int32) { this.n = n; }
            read(): int32 { return this.n; }
        }
        class View {
            readonly row: borrow<NumberRow, row>;
            constructor(row: NumberRow) { this.row = row; }
        }
        class Table {
            readonly view: origins<View, view>;
            readonly count: borrow<Count, count>;
            constructor(view: owned<View>, count: Count) {
                this.view = move(view);
                this.count = count;
            }
            sum(): int32 { return this.view.row.n + this.count.read(); }
        }
        export function main(): void {
            const first = new NumberRow(5);
            const second = new NumberRow(6);
            const table = new Table(new View(first), second);
            if (table.sum() !== 11) throw new Error("supplier");
        }
    `,
    );
    assert.doesNotMatch(code, /(?:Table|View|Count)\[ImmUnsafeAnyOrigin\]/);
});

test("a recursive generic class has one struct and releases each closed tree by steps", () => {
    const code = checkedOwner(
        "generic-forest",
        `
        class Node<T> {
            value: origins<T, value>;
            children: origins<Node<T>[], children>;
            constructor(value: owned<T>, children: owned<Node<T>[]>) {
                this.value = move(value);
                this.children = move(children);
            }
        }
        function count<T>(node: Node<T>): uint32 {
            let total: uint32 = 1;
            for (const child of node.children) total += count<T>(child);
            return total;
        }
        export function main(): void {
            const text = new Node<string>("a", [new Node<string>("b", []), new Node<string>("c", [])]);
            const numbers = new Node<int32>(1, []);
            if (count<string>(text) !== 3 || count<int32>(numbers) !== 1) throw new Error("trees");
        }
        `,
    );
    assert.equal(code.match(/^struct Node\[/gm)?.length, 1);
    assert.doesNotMatch(code, /^struct Node\[.*\]\(Planned/m);
});

test("a list releases optional tasks using each closed element's executor step", async () => {
    const source = `
        class Queue<T> {
            waiting: Task<T> | null;
            constructor() { this.waiting = null; }
            wait(this: mut<Queue<T>>, value: owned<Task<T>>): void { this.waiting = move(value); }
        }
        async function pause(): Task<void> {}
        async function give<T>(x: owned<T>): Task<T> { await pause(); return move(x); }
        export async function main(): Task<void> {
            let text = new Queue<string>();
            text.wait(give<string>("a"));
            let numbers = new Queue<int32>();
            numbers.wait(give<int32>(1));
            numbers.wait(give<int32>(2));
            const a: Queue<string>[] = [move(text), new Queue<string>()];
            const b: Queue<int32>[] = [move(numbers)];
            if (a.len() !== 2 || b.len() !== 1) throw new Error("lists");
        }
    `;
    const { files, manifest } = projectsOf({ source, library: true, turn: true, accepted: ["main"] }).projects[0];
    const code = files.map(file => file.text).join("\n");
    assert.equal(code.match(/^struct Queue\[/gm)?.length, 1);
    assert.doesNotMatch(code, /^struct Queue\[.*\]\(Planned/m);
    const output = { files, exports: manifest.exports };
    const [results] = await runAll([{ name: "stored-tasks", output, calls: [{ call: "main" }] }]);
    assert.deepEqual(results, [{}]);
});

test("a choice of tagged reads injects before binding the joined lifetime", () => {
    const code = checkedOwner(
        "tagged-read-suppliers",
        `
        class First { readonly n: int32; constructor(n: int32) { this.n = n; } }
        class Second { readonly n: int32; constructor(n: int32) { this.n = n; } }
        class Third { readonly n: int32; constructor(n: int32) { this.n = n; } }
        type Left = First | Second;
        type Whole = First | Second | Third;
        function read(left: Left, right: Whole, takeLeft: boolean): int32 {
            const value: borrow<Whole> = takeLeft ? left : right;
            return value.n;
        }
        export function main(): void {
            const left: Left = new Second(8);
            const right: Whole = new Third(9);
            if (read(left, right, true) !== 8 || read(left, right, false) !== 9) throw new Error("tagged");
        }
        `,
    );
    assert.doesNotMatch(code, /(?:Left|Whole)(?:_\d+)?Read\[ImmUnsafeAnyOrigin\]/);
});

test("an absent argument can be lent to an optional input without reading a payload", () => {
    const code = checkedOwner(
        "empty-read-argument",
        `
        class Item { readonly n: int32; constructor(n: int32) { this.n = n; } }
        function present(value: string | null): boolean { return value !== null; }
        function read(value: Item | null): int32 { return value === null ? 0 : value.n; }
        function count(value: int32 | null): int32 { return value ?? 0; }
        function next(): int32 { return 8; }
        function back(value: int32 | null): borrow<int32 | null, value> { return value; }
        export function main(): void {
            const item = new Item(3);
            if (!present("a") || present(null) || read(null) !== 0 || read(item) !== 3) throw new Error("presence");
            if (count(5) !== 5 || count(next()) !== 8 || (back(5) ?? 1) !== 5) throw new Error("number");
        }
        `,
    );
    assert.doesNotMatch(code, /None\.value\(\)|None is not None/);
});

test("a choice of fields can name the suppliers before it calls either branch", () => {
    const code = checkedOwner(
        "projected-rows",
        `
        class Row {
            values: string[];
            constructor(values: owned<string[]>) { this.values = move(values); }
        }
        function at(rows: Row[], i: uint32): borrow<Row> { return rows[i]; }
        function check(left: Row[], right: Row[], first: boolean, expected: string): void {
            const items: borrow<string[]> = first ? at(left, 0).values : at(right, 0).values;
            const row: borrow<Row> = left[0];
            const text: borrow<string> = first ? row.values[0] : items[0];
            if (text !== expected) throw new Error("choice");
        }
        export function main(): void {
            const a: Row[] = [new Row(["a"])];
            const b: Row[] = [new Row(["b"])];
            check(a, b, true, "a");
            check(a, b, false, "b");
        }
        `,
    );
    assert.doesNotMatch(code, /(?:Pointer\[List\[String\], |StringSpan\[)ImmUnsafeAnyOrigin/);
});

test("a nested choice of read loans keeps all three suppliers", () => {
    const code = checkedOwner(
        "nested-read-suppliers",
        `
        class Item { readonly n: int32; constructor(n: int32) { this.n = n; } }
        function choose(a: Item, b: Item, c: Item, i: int32): int32 {
            const part: borrow<Item> = i === 0 ? a : i === 1 ? b : c;
            return part.n;
        }
        export function main(): void {
            const a = new Item(4);
            const b = new Item(5);
            const c = new Item(6);
            if (choose(a, b, c, 0) !== 4 || choose(a, b, c, 1) !== 5 || choose(a, b, c, 2) !== 6) throw new Error("nested");
        }
        `,
    );
    assert.doesNotMatch(code, /Pointer\[Item, ImmUnsafeAnyOrigin\]/);
    assert.match(code, /origin_of\(a, b, c\)/);
});

test("a record supplied by a call keeps its input through an empty arm and coalescing", () => {
    const code = checkedOwner(
        "optional-record-suppliers",
        `
        class Item { readonly n: int32; constructor(n: int32) { this.n = n; } }
        class View {
            readonly item: borrow<Item, item>;
            constructor(item: Item) { this.item = item; }
        }
        function find(item: Item, ok: boolean): origins<View | null, item> {
            return ok ? new View(item) : null;
        }
        function choose(a: Item, b: Item, first: boolean, present: boolean): int32 {
            const result = present ? find(a, first) ?? find(b, true) : null;
            if (result === null) return 0;
            return result.item.n;
        }
        export function main(): void {
            const a = new Item(4);
            const b = new Item(5);
            if (choose(a, b, true, true) !== 4 || choose(a, b, false, true) !== 5 || choose(a, b, false, false) !== 0) throw new Error("record");
        }
        `,
    );
    assert.doesNotMatch(code, /View\[ImmUnsafeAnyOrigin\]/);
});

test("a guarded callback can name a receiver field at entry but cannot name a later owner", () => {
    const code = checkedOwner(
        "guarded-input-capture",
        `
        class Count {
            readonly n: int32; getValue(): int32 { return this.n; }
            constructor(n: int32) { this.n = n; }
        }
        function read(op: () => int32): boolean { return op() === 4; }
        class Store {
            readonly count: Count;
            constructor() { this.count = new Count(4); }
            check(b: boolean): boolean {
                const saved: borrow<Count> = this.count;
                return b && read(() => saved.getValue());
            }
        }
        function local(b: boolean): boolean {
            const later = new Count(4);
            return b && read(() => later.getValue());
        }
        export function main(): void {
            const store = new Store();
            if (store.check(false) || !store.check(true) || local(false) || !local(true)) throw new Error("callback");
        }
    `,
    );
    const homes = code.split("\n").filter(line => line.includes(": Keep[Callable"));
    assert.equal(homes.length, 2);
    assert.ok(homes.some(line => line.includes("origin_of(self.count)")));
    assert.ok(homes.some(line => line.includes("ImmUnsafeAnyOrigin")));
    assert.ok(homes.every(line => !line.includes("origin_of(later)") && !line.includes("origin_of(saved)")));
});

test("the native notice borrows two text buffers for one call only", () => {
    const source = `
        export type Notice = (message: string, name: string, code: string | null, detail: string | null) => void;
        export function send(notice: Notice, left: string, right: string): void {
            notice("event", "name", left, right);
        }
    `;
    const { files } = projectsOf({ source, library: true, accepted: ["send"] }).projects[0];
    const emitted = files.map(file => file.text).join("\n");
    assert.match(
        emitted,
        /var call: def\(Pointer\[NoneType, ImmUntrackedOrigin\], String, String, var Optional\[StringSpan\[_\]\], var Optional\[StringSpan\[_\]\]\) raises Failure thin/,
    );
    assert.doesNotMatch(emitted, /ImmUnsafeAnyOrigin|rebind_var\[/);
    const first = "first buffer ".repeat(12);
    const second = "second buffer ".repeat(12);
    const program = `from tsonic_program.app.entry import NativeNotice, Notice, send
from tsonic_runtime.fault import Failure
from tsonic_runtime.object import newobject, known, takeobject

comptime Context = Pointer[NoneType, ImmUntrackedOrigin]

@fieldwise_init
struct Saved(Movable):
    var text: Optional[StringSpan[ImmStaticOrigin]]

def report(context: Context, message: String, name: String, var code: Optional[StringSpan[_]], var detail: Optional[StringSpan[_]]) raises Failure:
    print(String(code.value()))
    print(String(detail.value()))

def finish(context: Context) raises Failure:
    var saved = takeobject[Saved](context)
    print(saved.text is None)

def main():
    var state = newobject(Saved(None))
    var notice = Notice(UInt32(4294967295), newobject(NativeNotice(state, report, finish)))
    var left = String("${first}")
    var right = String("${second}")
    try:
        send(notice, StringSpan(left), StringSpan(right))
    except failure:
        print("failure")
    notice.release()
`;
    const check = memoryCheck();
    check.env = {};
    assert.equal(runOutput(files, "notice-origins", program, [], check), first + "\n" + second + "\nTrue\n");

    const escapes = program.replace("print(String(code.value()))", "known[Saved](context)[].text = code^");
    assert.throws(
        () => runOutput(files, "notice-escape", escapes),
        error =>
            /known\[Saved\].*text = code/.test(error.message) &&
            /cannot implicitly convert|origin.*(lifetime|outlive|mismatch)|incompatible.*origin/i.test(error.message),
    );
});
