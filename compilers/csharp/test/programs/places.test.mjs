import { run } from "../support/generated-program.mjs";
import assert from "node:assert/strict";
import { application, moduleSource, sdkTargets } from "../support/project.mjs";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import test from "node:test";

test("unused returned places preserve direct and indirect calls and failures", () => {
    const cwd = temporaryDirectory("csharp places ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `
class Box {
    calls: int32;
    value: int32;
    constructor() { this.calls = 0; this.value = 1; }
}
function slot(box: mut<Box>): mut<int32> {
    box.calls += 1;
    return box.value;
}
function twice(box: mut<Box>): mut<int32> {
    box.calls += 2;
    return box.value;
}
function attempt(box: mut<Box>): mut<int32> {
    box.calls += 1;
    if (box.calls > 0) throw new Error("slot");
    return box.value;
}
export function direct(): int32 {
    let box = new Box();
    { let unused: mut<int32> = slot(box); }
    return box.calls;
}
export function indirect(flag: boolean): int32 {
    let box = new Box();
    const fn: (input: mut<Box>) => mut<int32> = flag ? slot : twice;
    { let unused: mut<int32> = fn(box); }
    return box.calls;
}
export function chain(): int32 {
    let box = new Box();
    { let a: mut<int32> = slot(box); let b: mut<int32> = a; let c: mut<int32> = b; c = 7; }
    return box.calls * 10 + box.value;
}
export function failed(): int32 {
    let box = new Box();
    try { let unused: mut<int32> = attempt(box); }
    catch (error) { return box.calls; }
    return -1;
}
export function main(): void {
    if (direct() !== 1) throw new Error("direct");
    if (indirect(true) !== 1 || indirect(false) !== 2) throw new Error("indirect");
    if (chain() !== 17) throw new Error("chain");
    if (failed() !== 1) throw new Error("failure");
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 90000 });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 45000 });
});

test("map updates preserve order and removed keys reenter at the end", () => {
    const cwd = temporaryDirectory("csharp map ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Map } from "common:collections";
export function main(): void {
    let table = new Map<string, int32>();
    table.set("one", 1);
    table.set("two", 2);
    let other = new Map<string, int32>();
    other.set("two", 20);
    table.set("two", (other.get("two") ?? 0) - 18);
    if (table["one"] !== 1 || table["two"] !== 2) throw new Error("foreign entry");
    const first = table.replace("one", 3);
    const saved = table.get("one") ?? 0;
    const second = table.remove("one");
    table.set("one", saved - 2);
    table.set("one", (table.get("one") ?? 0) + 1);
    if (table["one"] !== 2) throw new Error("stale entry");
    table.set("one", 1);
    let order: int32 = 0;
    for (const entry of table) {
        if (entry.key !== "two" && entry.key !== "one") throw new Error("wrong key");
        order = order * 10 + entry.value;
    }
    let rows: int32[] = [3,4];
    let total: int32 = 0;
    for (const x of rows) {
        for (const entry of table) {
            if (x === 3) continue;
            total = total + x + entry.value;
        }
    }
    let last: uint32 = 0;
    for (const c of "a😀") last = c.code;
    if (total !== 11 || last !== 128512) throw new Error("traversal");
    if (first === null || first !== 1 || second === null || second !== 3 || order !== 21 || table["one"] !== 1 || table.containsKey("three")) throw new Error("wrong order or value");
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const code = moduleSource(cwd);
    assert.match(code, /!Text\.Equal\(/);
    const types = moduleSource(cwd);
    assert.match(types, /AggressiveInlining\)\]\s+internal static OptionalInt32 From\(int\? value\)/);
    assert.doesNotMatch(code, /uint link\d+|\.Get\([^;]+, out /);
    assert.match(code, /\.TryNextScalar\(ref \w+, out var c\)/);
    assert.match(code, /foreach \(int x in rows\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 90000 });
});

test("a loan forwarded out of a nested try keeps the scope of its initializer", () => {
    const cwd = temporaryDirectory("csharp forwarded loan ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `
class Box { readonly value: int32; constructor() { this.value = 1; } }
function later(input: int32): int32 {
    if (input === 0) throw new Error("later");
    return input;
}
function nested(input: int32): int32 {
    const box = new Box();
    try {
        const [item, value] = [box, later(input)];
        return item.value + value;
    } catch (error) { return box.value * 100; }
}
export function main(): void {
    if (nested(0) !== 100 || nested(2) !== 3) throw new Error("forwarded loan");
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 90000 });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 45000 });
});

test("a selected prefix extends only on its own arm and keeps failed suffixes separate", () => {
    const cwd = temporaryDirectory("selected prefix ");
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    application(cwd);
    writeFileSync(
        join(cwd, "src/main.ts"),
        `
function part(i: int32): string {
    if (i === 2) throw new Error("stop");
    return "x";
}
export function main(): void {
    let s = "a";
    let wrapped: string | null = "0";
    let xs: string[] = ["first"];
    for (let i: int32 = 0; i < 4; i += 1) {
        try {
            if (wrapped !== null) wrapped = wrapped + part(i);
            xs = [...xs, part(i)];
            s = i === 1 ? "b" : s + (i === 0 ? part(i) : ".");
        } catch (e) {
            if (xs.len() !== 3 || s !== "b") throw new Error("early replacement");
        }
    }
    if (wrapped === null || wrapped !== "0xxx" || s !== "b." || xs.len() !== 4 || xs[0] !== "first" || xs[3] !== "x") throw new Error("prefix");
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 90000 });
    const code = moduleSource(cwd);
    assert.match(code, /Text\.Extend\(ref /);
    assert.match(code, /\.AppendOwned\(0U, @?\w+\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 60000 });
});

test("scalar inputs distinguish prepared values, mutable places and result origins", () => {
    const cwd = temporaryDirectory("csharp scalar inputs ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `
function fib(n: int32): int32 { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
function pair(old: int32, now: mut<int32>): int32 { now += 1; return old; }
function same(text: string, other: string): boolean { return text === other; }
function change(text: mut<string>): string { text = "new"; return "old"; }
function unchanged(line: string): boolean { return same(line, "old"); }
function source(other: int32, n: int32): borrow<int32, n> { return n; }
export function main(): void {
    let n: int32 = 7;
    if (pair(n, n) !== 7 || n !== 8) throw new Error("argument order");
    let text = "old";
    if (!unchanged(text)) throw new Error("read");
    if (!same(text, change(text)) || text !== "new") throw new Error("changed before read");
    const kept: borrow<int32> = source(0, n);
    if (fib(kept) !== 21) throw new Error("recursion");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 90000 });
    const code = moduleSource(cwd);
    assert.match(code, /int fib\(int n\)/);
    assert.match(code, /\bsame\((?:in )?line,/);
    assert.match(code, /int pair\(int old, ref int now\)/);
    assert.match(code, /int source\(int other, in int n\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 45000,
    });
});

test("only the outer slice write is unchecked and a failed index or value leaves the text intact", () => {
    const cwd = temporaryDirectory("csharp slice write ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    const source = `
import { unsafe } from "lang:unsafe";
function update(a: mut<Slice<string>>, b: uint32[], i: uint32, c: string[], j: uint32): boolean {
    try {
        unsafe(() => a[b[i]] = c[j]);
        return true;
    } catch (e) { return false; }
}
export function main(): void {
    let xs: string[] = ["prefix", "old"];
    const indices: uint32[] = [0];
    const words: string[] = ["new"];
    if (update(xs.slice(1), indices, 1, words, 0)) throw new Error("index");
    if (update(xs.slice(1), indices, 0, words, 1)) throw new Error("value");
    if (xs[0] !== "prefix" || xs[1] !== "old") throw new Error("changed after failure");
    if (!update(xs.slice(1), indices, 0, words, 0)) throw new Error("store");
    if (xs[0] !== "prefix" || xs[1] !== "new") throw new Error("offset");`;
    const compile = (extra, flags) => {
        writeFileSync(join(cwd, "src/main.ts"), source + extra + "\n}");
        execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build", ...flags], {
            cwd,
            timeout: 60000,
        });
        execFileSync("dotnet", ["run", "-c", "Release", "--project", "Example.csproj", ...sdkTargets(cwd)], {
            cwd,
            timeout: 60000,
        });
        const body = moduleSource(cwd).match(/internal static bool Update\([^]*?\n    \}/)?.[0];
        assert.ok(body, "missing update");
        assert.match(body, /b\.At\(/);
        assert.match(body, /c\.At\(/);
        assert.match(body, flags.includes("--test") ? /a\.At\(/ : /a\.Element\(/);
        return body.match(/\b[abc]\.At\(|Messages\.Bounds\)/g)?.length ?? 0;
    };
    const release = compile("", []);
    assert.equal(compile("", ["--test"]), release + 1);
    compile(
        `
    if (update(xs.slice(2), indices, 0, words, 0)) throw new Error("empty slice");`,
        ["--test"],
    );
});

test("a final scalar choice needs no saved result and only the marked function has the inline hint", () => {
    const cwd = temporaryDirectory("csharp final choice ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { attr, inline } from "lang:attributes";

function steps(n: int32): int32 { return n === 0 ? 1 : steps(n - 1) + 1; }
function plain(n: int32, m: int32): int32 { return n > m ? n : m; }
attr(inline);
function explicit(n: int32, m: int32, a: int32): int32 {
    return n === 0 ? a : explicit(n - 1, m, a + m);
}
function guarded(n: int32, mark: mut<int32>): int32 {
    try { return n > 0 ? steps(n) : 0; }
    finally { mark += 1; }
}
export function main(): void {
    let mark: int32 = 0;
    if (guarded(4,mark) !== 5 || guarded(0,mark) !== 0 || mark !== 2) throw new Error("guard");
    if (plain(4,1) !== 4 || plain(1,4) !== 4 || explicit(4,3,2) !== 14) throw new Error("choice");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const methods = moduleSource(cwd).match(
        /^(?:    \[global::System\.Runtime\.CompilerServices\.MethodImpl\(\n {8}global::System\.Runtime\.CompilerServices\.MethodImplOptions\.AggressiveInlining\)\]\n)?    internal static int @?\w+\([^)]*\)\n[^]*?^    \}/gm,
    );
    assert.equal(methods.length, 4);
    const find = parameters => methods.find(method => method.includes("(" + parameters + ")"));
    const hint = /MethodImplOptions\.AggressiveInlining/g;
    for (const [signature, hints] of [
        ["int n", 0],
        ["int n, int m", 0],
        ["int n, int m, int a", 1],
    ]) {
        const code = find(signature);
        assert.equal((code.match(hint) ?? []).length, hints, code);
        assert.doesNotMatch(code, /default!|goto|try \{/, code);
    }
    assert.doesNotMatch(find("int n, ref int mark"), /AggressiveInlining|if \(way\d+[^)]*\) \{\s*\}/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("a labelled break skips empty release intervals and still ends the outer owner", () => {
    const cwd = temporaryDirectory("csharp labelled release ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";

class Counted {
    ends: Arc<Atomic<int32>>;
    constructor(ends: owned<Arc<Atomic<int32>>>) { this.ends = move(ends); }
    @drop end(this: mut<Counted>): void { this.ends.value.store(this.ends.value.load() + 1); }
}
function run(stop: int32, ends: Arc<Atomic<int32>>): int32 {
    let sum: int32 = 0;
    rows: for (let i: int32 = 0; i < 2; i += 1) {
        const item = new Counted(ends.clone());
        for (let j: int32 = 0; j < 3; j += 1) {
            sum += 1;
            if (sum === stop) break rows;
        }
        sum += 10;
    }
    return sum;
}
export function main(): void {
    const ends = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    if (run(2,ends) !== 2 || ends.value.load() !== 1) throw new Error("early release");
    if (run(9,ends) !== 26 || ends.value.load() !== 3) throw new Error("normal release");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    assert.doesNotMatch(moduleSource(cwd), /if \(case\d+ == \d+\) \{\s*\}/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("a plain local Shared copy needs no end across a labelled break and a failed index", () => {
    const cwd = temporaryDirectory("csharp shared claim ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Arc } from "common:arc";

function sum(index: uint32, stop: int32): int32 {
    const items = [new Arc<int32>(2), new Arc<int32>(3)];
    let n: int32 = 0;
    try {
        rows: for (let i: int32 = 0; i < 3; i += 1) {
            const part = items[index].clone();
            for (let j: int32 = 0; j < 2; j += 1) {
                n += part.value;
                if (n === stop) break rows;
            }
        }
    } catch { return -1; }
    return n;
}
export function main(): void {
    if (sum(0, 4) !== 4 || sum(1, 0) !== 18 || sum(2, 1) !== -1) throw new Error("sum");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const method = moduleSource(cwd).match(/internal static int Sum\(uint index, int stop\)[^]*?^    \}/m)[0];
    assert.match(method, /ArcInt32 part = items\.At\(\w+(?:, "[^"]+")?\)\.Clone\(\);/);
    assert.match(method, /finally \{ part\.Release\(\); \}/);
    assert.doesNotMatch(method, /part\.End\(|\.Copy\(|finally \{\s*\}|Messages\.Bounds/);
    assert.equal(method.split("items.At(").length - 1, 1);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("hooks, fields, guarded moves, pending results and frames retain their own cleanup", () => {
    const cwd = temporaryDirectory("csharp shared exits ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";

class Tick {
    log: Arc<Atomic<int32>>;
    constructor(log: Arc<Atomic<int32>>) { this.log = log.clone(); }
    @drop end(this: mut<Tick>): void { this.log.value.store(this.log.value.load() + 1); }
}
class Pair {
    first: Arc<Tick>;
    second: int32;
    constructor(log: Arc<Atomic<int32>>, fail: boolean) {
        this.first = new Arc<Tick>(new Tick(log));
        if (fail) throw new Error("field");
        this.second = 1;
    }
}
function sink(item: owned<Arc<Tick>>): void {}
function guarded(log: Arc<Atomic<int32>>, take: boolean): void {
    const item = new Arc<Tick>(new Tick(log));
    if (take) sink(move(item));
    if (log.value.load() !== (take ? 1 : 0)) throw new Error("flag");
}
function result(log: Arc<Atomic<int32>>, fail: boolean): Arc<Tick> {
    try { return new Arc<Tick>(new Tick(log)); }
    finally { if (fail) throw new Error("lost"); }
}
async function ready(): Task<void> {}
async function hold(log: owned<Arc<Atomic<int32>>>): Task<void> {
    const held = new Arc<Tick>(new Tick(log));
    await ready();
    if (log.value.load() !== 0) throw new Error("frame");
}
export async function main(): Task<void> {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    guarded(log, false);
    if (log.value.load() !== 1) throw new Error("kept");
    log.value.store(0);
    guarded(log, true);
    if (log.value.load() !== 1) throw new Error("moved");
    try { const pair = new Pair(log, true); } catch (error) { if (error.message !== "field") throw move(error); }
    if (log.value.load() !== 2) throw new Error("partial");
    try { const lost = result(log, true); } catch (error) { if (error.message !== "lost") throw move(error); }
    if (log.value.load() !== 3) throw new Error("loss");
    { const kept = result(log, false); if (log.value.load() !== 3) throw new Error("early"); }
    if (log.value.load() !== 4) throw new Error("result");
    log.value.store(0);
    await hold(log.clone());
    if (log.value.load() !== 1) throw new Error("end");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("a walking consumer reaches each leaf once and closes forwarding frames inside out", () => {
    const cwd = temporaryDirectory("csharp relay ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(join(cwd, "src/main.ts"), relaySource);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const code = moduleSource(cwd);
    assert.match(code, /\.MoveNext\(out \w+\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

const relaySource = `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Sequence } from "lang:sequences";

function* tree(n: owned<int32>): Sequence<int32> {
    if (n < 3) { yield n; return; }
    yield* tree(n - 1);
    yield* tree(n - 2);
}
function* changed(): Sequence<int32> {
    for (const n of tree(3)) yield n + 1;
}
function* child(log: owned<Arc<Atomic<int32>>>, fail: owned<boolean>): Sequence<int32> {
    try { yield 4; yield 5; }
    finally {
        log.value.store(log.value.load() * 10 + 1);
        if (fail) throw new Error("inner");
    }
}
function* relay(log: owned<Arc<Atomic<int32>>>): Sequence<int32> { yield* child(move(log), false); }
function first(log: Arc<Atomic<int32>>): int32 {
    let seen: int32 = 0;
    for (const n of relay(log.clone())) { seen += n; if (n === 4) break; }
    return seen;
}
function* outer(log: owned<Arc<Atomic<int32>>>, fail: owned<boolean>): Sequence<int32> {
    try { yield* child(log.clone(), fail); }
    finally {
        log.value.store(log.value.load() * 10 + 2);
        if (fail) throw new Error("outer");
    }
}
function digits(xs: owned<Sequence<int32>>): int32 {
    let sum: int32 = 0;
    for (const n of move(xs)) sum = sum * 10 + n;
    return sum;
}
export function main(): void {
    let sum: int32 = 0;
    for (const n of tree(5)) sum = sum * 10 + n;
    if (sum !== 21221 || digits(tree(5)) !== 21221 || digits(changed()) !== 32) throw new Error("values");
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    if (first(log) !== 4 || log.value.load() !== 1) throw new Error("stopped");
    log.value.store(0);
    let seen: int32 = 0;
    try {
        for (const n of outer(log.clone(), true)) { seen += n; if (n === 4) break; }
        throw new Error("close");
    } catch (e) { if (e.message !== "outer") throw move(e); }
    if (seen !== 4 || log.value.load() !== 12) throw new Error("break");
    log.value.store(0);
    try {
        for (const n of outer(log.clone(), false)) { if (n === 4) throw new Error("consumer"); }
        throw new Error("lost");
    } catch (e) { if (e.message !== "consumer") throw move(e); }
    if (log.value.load() !== 12) throw new Error("unwind");
}`;

test("async moves use direct answers, native waits and protected ownership gates", () => {
    const cwd = temporaryDirectory("csharp async moves ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { AsyncSequence } from "lang:sequences";

async function tick(): Task<int32> { return 6; }
async function* plain(): AsyncSequence<int32> { yield 1; yield 2; }
async function* wait(n: owned<int32>): AsyncSequence<int32> {
    yield n;
    yield await tick();
}
async function* failing(): AsyncSequence<int32> {
    yield await tick();
    throw new Error("request");
}
async function* guarded(): AsyncSequence<int32> {
    try { yield 7; throw new Error("next"); }
    catch (e) { yield 8; }
}
async function* ownedItems(): AsyncSequence<string> { yield "a"; yield "b"; }
export async function main(): Task<void> {
    let sum: int32 = 0;
    for await (const n of plain()) sum = sum * 10 + n;
    for await (const n of wait(3)) sum = sum * 10 + n;
    for await (const n of guarded()) sum = sum * 10 + n;
    if (sum !== 123678) throw new Error("delivery");
    try {
        for await (const n of failing()) sum += n;
        throw new Error("missing");
    } catch (e) { if (e.message !== "request" || sum !== 123684) throw move(e); }
    for await (const s of ownedItems()) {
        if (s !== "a") throw new Error("owner");
        break;
    }
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const code = moduleSource(cwd);
    assert.match(code, /IAsyncEnumerator<int> Produce\(\)/);
    assert.match(code, /: AsyncIterator<int>/);
    assert.match(code, /: AsyncIterator<Text>/);
    assert.match(code, /await \w+\.MoveNextAsync\(\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("one lent root stays stable across a branch or yield without moving unrelated scalars or tasks off the CLR", () => {
    const cwd = temporaryDirectory("csharp mixed activation ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Sequence } from "lang:sequences";

class Box { n: int32; constructor(n: int32) { this.n = n; } }
function join(box: Box, n: int32): int32 { return box.n + n; }
async function tick(): Task<int32> { return 2; }
async function count(base: owned<int32>): Task<int32> {
    const next = base + 1;
    const box_2: int32 = 7;
    const box = new Box(box_2);
    return next + join(box, await tick());
}
function add(n: mut<int32>, value: int32): void { n += value; }
async function branch(flag: owned<boolean>): Task<int32> {
    let n: int32 = 40;
    const pending = tick();
    if (flag) add(n, await move(pending)); else return n + 1;
    return n;
}
function* held(): Sequence<int32> {
    let i: int32 = 3;
    let p: mut<int32> = i;
    yield 1; p += 1; yield p;
}
export async function main(): Task<void> {
    let total: int32 = 0;
    for (const n of held()) total = total * 10 + n;
    if (total !== 14) throw new Error("held");
    if (await count(32) !== 42) throw new Error("mixed");
    if (await branch(true) !== 42 || await branch(false) !== 41) throw new Error("branch");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 90000 });
    const code = moduleSource(cwd);
    const bodies = ["count", "branch"].map(name => code.split(` ${name}(global::`)[1].split("\n    }")[0]);
    for (const [body, field] of [
        [bodies[0], "box"],
        [bodies[1], "n"],
    ]) {
        assert.equal(body.match(/Loan\.Of\(new Cell</g)?.length, 1, body);
        assert.match(body, new RegExp(`var ${field} = Loan\\.Of\\(new Cell<`));
    }
    assert.match(bodies[0], /int box_2 = /);
    assert.match(bodies[0], /int next = /);
    assert.match(bodies[1], /Job<int, PlainItems<int>> pending = (?:global::Tsonic\.Generated\.)?@?\w+\.tick\(\);/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("an owned interface value is one object, also in a loop, across a wait and as a result", () => {
    const cwd = temporaryDirectory("csharp interface cells ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";
interface Sized { size(): int32; }
class Box implements Sized {
    n: int32;
    log: Arc<Atomic<int32>>;
    constructor(n: int32, log: Arc<Atomic<int32>>) { this.n = n; this.log = log.clone(); }
    size(): int32 { return this.n; }
    @drop end(this: mut<Box>): void { this.log.value.store(this.log.value.load() * 10 + this.n); }
}
function read(value: Sized): int32 { return value.size(); }
function give(log: Arc<Atomic<int32>>): Sized { return new Box(3, log); }
function local(log: Arc<Atomic<int32>>): void {
    const a: Sized = new Box(1, log);
    const b: Sized = new Box(2, log);
    const c = give(log);
    if (read(a) + read(b) + read(c) !== 6) throw new Error("storage");
}
async function ready(): Task<void> {}
async function wait(log: owned<Arc<Atomic<int32>>>): Task<void> {
    const item: Sized = new Box(4, log);
    await ready();
    if (read(item) !== 4) throw new Error("receiver");
    throw new Error("after");
}
export async function main(): Task<void> {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    local(log);
    if (log.value.load() !== 321) throw new Error("local ends");
    try { await wait(log.clone()); } catch (error) { if (error.message !== "after") throw move(error); }
    for (let i: int32 = 5; i <= 6; i += 1) {
        const item: Sized = new Box(i, log);
        if (read(item) !== i) throw new Error("loop");
    }
    if (log.value.load() !== 321456) throw new Error("ends");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 90000 });
    const code = moduleSource(cwd);
    // The box is the object of the class. C# code by hand allocates the same one for a class behind an interface.
    assert.equal(code.match(/Binding\.Box<Box, CompilerServices\.UnwindBox>/g)?.length, 5);
    // The imported process module has its own OptionalFrame conversion.
    // Check every module that constructs a boxed interface, including its async body.
    const clients = code.split("// <auto-generated/>").filter(unit => unit.includes("Binding.Box<Box,"));
    assert.ok(clients.length > 0);
    for (const client of clients) {
        assert.doesNotMatch(client, /\bFrame\?/);
    }
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 60000,
    });
});

test("a stored cleanup receiver restores its changed child on every exit", () => {
    const cwd = temporaryDirectory("stored receiver ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    const file = join(cwd, "src/main.ts");
    const program = `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";

function fail(message: string): void { throw new Error(message); }
class Child {
    log: Arc<Atomic<int32>>;
    digit: int32;
    fail: boolean;
    constructor(log: Arc<Atomic<int32>>, fail: boolean) {
        this.log = log.clone();
        this.digit = 2;
        this.fail = fail;
    }
    @drop end(this: mut<Child>): void {
        this.log.value.store(this.log.value.load() * 10 + this.digit);
        if (this.fail) fail("child");
    }
}
class Edit {
    item: mut<Child, item>;
    constructor(item: mut<Child>) { this.item = item; }
}
class Parent {
    child: Child;
    fail: boolean;
    constructor(log: Arc<Atomic<int32>>, mode: int32) {
        this.child = new Child(log, mode === 2);
        this.fail = mode === 1;
    }
    @drop end(this: mut<Parent>): void {
        let edit = new Edit(this.child);
        edit.item.log.value.store(edit.item.log.value.load() * 10 + 1);
        edit.item.digit = 7;
        if (this.fail) fail("parent");
    }
}
function check(mode: int32, expected: int32): void {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    { const parent = new Parent(log, mode); }
    if (log.value.load() !== expected) throw new Error("receiver");
}
export function main(): void {
    check(0, 17);
    check(1, 137);
    check(2, 174);
}`;
    const command = resolve(process.env.TSONIC_CSHARP_COMMAND);
    writeFileSync(file, program);
    const refused = spawnSync(process.execPath, [command, "check"], { cwd, encoding: "utf8", timeout: 90000 });
    assert.equal(refused.status, 1);
    assert.equal(((refused.stdout + refused.stderr).match(/DROP03/g) ?? []).length, 2);
    // Both hooks must contain their own failures. Keep a distinct digit for each handler.
    const handled = program
        .replace(
            'fail("parent");',
            '{ try { fail("parent"); } catch { edit.item.log.value.store(edit.item.log.value.load() * 10 + 3); } }',
        )
        .replace(
            'fail("child");',
            '{ try { fail("child"); } catch { this.log.value.store(this.log.value.load() * 10 + 4); } }',
        );
    writeFileSync(file, handled);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 90000 });
    const source = moduleSource(cwd);
    assert.match(source, /finally \{ __releasePlace = __releaseHome\.Value; \}/);
    assert.doesNotMatch(source, /Cell<Child>\(__releasePlace\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("whole union reads keep typed input and return locations while payload callers retain the descriptor", () => {
    const code = run(`type Item = string | boolean | int32;
type Pair = { left: Item; right: Item };
function same(value: Item): boolean { return is<string>(value); }
function forward(value: Item): boolean { return same(value); }
function mixed(value: Item): boolean { return is<string>(value); }
function pick(pair: Pair, first: boolean): borrow<Item, pair> {
    return first ? pair.left : pair.right;
}
export function main(): void {
    let pair: Pair = { left: "one", right: 12 };
    if (!forward(pair.left) || forward(pair.right)) throw new Error("forward");
    if (!mixed(pair.left) || mixed(false)) throw new Error("mixed");
    if (!same(pick(pair, true)) || same(pick(pair, false))) throw new Error("selection");
    pair.left = false;
    pair.right = "two";
    if (same(pick(pair, true)) || !same(pick(pair, false))) throw new Error("replacement");
}`);
    assert.match(code, /bool Same\(in Item value\)/);
    assert.match(code, /bool Forward\(in Item value\)/);
    assert.match(code, /bool Mixed\((?:[\w.]+\.)?UnionLoan value\)/);
    assert.match(code, /(?:ref readonly Item|Loan<Item>) Pick\(/);
    assert.doesNotMatch(code, /(?:Same|Forward)\((?:[\w.]+\.)?UnionLoan\./);
});

test("failed constructors release installed fields in reverse arrival and completed records in reverse declaration", () => {
    run(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";
class Mark {
    log: Arc<Atomic<int32>>;
    digit: int32;
    constructor(log: Arc<Atomic<int32>>, digit: int32) { this.log = log.clone(); this.digit = digit; }
    @drop end(this: mut<Mark>): void { this.log.value.store(10 * this.log.value.load() + this.digit); }
}
class Three {
    first: Mark;
    second: Mark;
    third: Mark;
    constructor(log: Arc<Atomic<int32>>, phase: int32) {
        this.second = new Mark(log, 2);
        this.first = new Mark(log, 1);
        if (phase === 0) throw new Error("before");
        this.third = new Mark(log, 3);
        if (phase === 1) throw new Error("after");
    }
}
class InOrder {
    first: Mark;
    second: Mark;
    third: Mark;
    constructor(log: Arc<Atomic<int32>>, fail: boolean) {
        this.first = new Mark(log, 1);
        this.second = new Mark(log, 2);
        if (fail) throw new Error("ordered");
        this.third = new Mark(log, 3);
    }
}
function build(log: Arc<Atomic<int32>>, phase: int32): void { const three = new Three(log, phase); }
function create(log: Arc<Atomic<int32>>, fail: boolean): void { const ordered = new InOrder(log, fail); }
export function main(): void {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    try { create(log, true); throw new Error("missing"); }
    catch (e) { if (e.message !== "ordered") throw move(e); }
    if (log.value.load() !== 21) throw new Error("arrival");
    log.value.store(0);
    try { build(log, 0); throw new Error("missing"); }
    catch (e) { if (e.message !== "before") throw move(e); }
    if (log.value.load() !== 12) throw new Error("reversed arrival");
    log.value.store(0);
    try { build(log, 1); throw new Error("missing"); }
    catch (e) { if (e.message !== "after") throw move(e); }
    if (log.value.load() !== 321) throw new Error("completed");
    log.value.store(0);
    build(log, 2);
    if (log.value.load() !== 321) throw new Error("normal");
}`);
});

test("a checked element under finally releases both owners exactly once on every edge", () => {
    const code = run(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";
class Mark {
    log: Arc<Atomic<int32>>;
    digit: int32;
    constructor(log: Arc<Atomic<int32>>, digit: int32) { this.log = log.clone(); this.digit = digit; }
    @drop end(this: mut<Mark>): void { this.log.value.store(10 * this.log.value.load() + this.digit); }
}
function read(items: int32[], i: uint32, log: Arc<Atomic<int32>>): int32 {
    const outer = new Mark(log, 1);
    try {
        const inner = new Mark(log, 2);
        return items[i];
    } finally { log.value.store(10 * log.value.load() + 3); }
}
export function main(): void {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    const items: int32[] = [9];
    if (read(items, 0, log) !== 9 || log.value.load() !== 231) throw new Error("success");
    log.value.store(0);
    try { read(items, 1, log); throw new Error("no fault"); }
    catch (error) { if (error.message !== "The index is out of range") throw move(error); }
    if (log.value.load() !== 231) throw new Error("failure");
}`);
    const body = code.match(/internal static int Read\([^]*?\n    \}/)?.[0];
    assert.ok(body, "missing reader");
    assert.equal(body.match(/items\.(?:At|Element)\(/g)?.length, 1);
    assert.equal(body.match(/items\.At\(|Messages\.Bounds\)/g)?.length, 1);
});

test("two whole union fields lend a conditional local and a mutable input can forward a read", () => {
    const code = run(`type Choice = string | int32;
type Pair = { left: Choice; right: Choice };
function text(value: Choice): boolean { return is<string>(value); }
function choose(pair: Pair, first: boolean): boolean {
    const selected: borrow<Choice> = first ? pair.left : pair.right;
    return text(selected);
}
function change(value: mut<Choice>): boolean {
    const old = text(value);
    value = 5;
    return old && !text(value);
}
export function main(): void {
    let pair: Pair = { left: "yes", right: 9 };
    if (!choose(pair, true) || choose(pair, false)) throw new Error("choice");
    if (!change(pair.left) || choose(pair, true)) throw new Error("read");
}`);
    assert.match(code, /ref readonly Choice selected = ref \(first \? ref pair\._left : ref pair\._right\)/);
    assert.match(code, /bool Change\(ref Choice value\)/);
    assert.doesNotMatch(code, /=> ref value\b/);
});

test("direct construction infers the local type while a converted payload keeps the union type", () => {
    const code = run(`class Point { x: int32; constructor(x: int32) { this.x = x; } }
class Unknown { }
type Choice = Point | Unknown;
function get(value: Choice): int32 { return is<Point>(value) ? value.x : 0; }
export function main(): void {
    let point = new Point(4);
    let choice: Choice = new Point(7);
    if (point.x + get(choice) !== 11) throw new Error("type");
}`);
    assert.match(code, /var point = new Point\(4\);/);
    assert.match(code, /Choice choice = (?:\(Choice\)\()?new Point\(7\)/);
    assert.doesNotMatch(code, /var choice = new Point/);
});

test("a readonly input used after a later argument has no second name", () => {
    const code = run(`class Pair { a: int32; b: int32; constructor(n: int32) { this.a = n; this.b = n; } }
function read(pair: Pair, n: int32): int32 { return pair.a + n; }
function next(n: mut<int32>): int32 { n += 1; return n; }
function step(pair: Pair, n: mut<int32>): int32 { return read(pair, next(n)); }
export function main(): void {
    let pair = new Pair(4);
    let n: int32 = 2;
    if (step(pair, n) !== 7 || n !== 3) throw new Error("read");
}`);
    assert.doesNotMatch(code, /ref readonly Pair \w+ = ref pair;/);
    assert.match(code, /Read\((?:in )?pair,/);
});

test("a conditional constructs the union before copying a selected value", () => {
    // Put the union's payload in separate storage so a copy has a native operation.
    const fields = Array.from({ length: 260 }, (_, i) => "n" + i);
    const code = run(`import { Copy } from "lang:capabilities";
class Left implements Copy { readonly text: string; constructor(value: string) { this.text = value; } }
class Right implements Copy { readonly text: string; constructor(value: string) { this.text = value; } }
class Wide implements Copy {
    ${fields.map(name => name + ": int32;").join(" ")}
    constructor() { ${fields.map(name => "this." + name + " = 0;").join(" ")} }
}
type Choice = Left | Right | Wide;
function pick(first: boolean): Choice {
    const item: Choice = first ? new Left("left") : new Right("right");
    return move(item);
}
export function main(): void {
    const one = pick(true);
    const two = pick(false);
    if (!is<Left>(one) || one.text !== "left" || !is<Right>(two) || two.text !== "right")
        throw new Error("choice");
}`);
    assert.match(code, /Choice item = first\s*\?/);
    assert.match(code, /\(\(Choice\)\(new Left\(.*?\)\)\)\.Copy\(\)/);
});

test("a saved arm supplies the original payload after a later argument mutates its place", () => {
    const code = run(`import { Copy } from "lang:capabilities";
class First implements Copy { n: int32; constructor(n: int32) { this.n = n; } }
class Second implements Copy { n: int32; constructor(n: int32) { this.n = n; } }
class Input { at: First; constructor(n: int32) { this.at = new First(n); } }
class Result {
    value: First | Second;
    constructor(value: First | Second, other: First) {
        this.value = value;
        if (other.n !== 3) throw new Error("other");
    }
}
function read(row: mut<Input>): First { row.at = new First(9); return new First(3); }
function get(row: mut<Input>): int32 {
    const choice = new Result(row.at, read(row));
    return is<First>(choice.value) ? choice.value.n : 0;
}
export function main(): void {
    let row = new Input(1);
    if (get(row) !== 1 || row.at.n !== 9) throw new Error("choice");
}`);
    assert.match(code, /internal Result\(in FirstOrSecond value,/);
});

test("adjacent converted constructor arguments retain their place in the call", () => {
    const code = run(`import { Copy } from "lang:capabilities";
class Push implements Copy { readonly n: int32; constructor(n: int32) { this.n = n; } }
class Pop implements Copy { readonly n: int32; constructor(n: int32) { this.n = n; } }
type Operation = Push | Pop;
class Start implements Copy { }
class Stop implements Copy { }
type Phase = Start | Stop;
class Collector {
    sum: int32;
    constructor() { this.sum = 0; }
    record(this: mut<Collector>, prefix: int32, operation: owned<Operation>, phase: owned<Phase>): void {
        const n = is<Push>(operation) ? operation.n : -operation.n;
        this.sum += prefix + (is<Start>(phase) ? n : -n);
    }
}
function run(c: mut<Collector>, n: int32, add: boolean): void {
    if (add) {
        c.record(1, new Push(n), new Start());
        return;
    }
    c.record(1, new Pop(n), new Stop());
}
export function main(): void {
    let c = new Collector();
    run(c, 3, true);
    run(c, 5, false);
    if (c.sum !== 10) throw new Error("count");
}`);
    assert.match(code, /\.Record\(1, new Push\(n\), new MainStart\(\)\)/);
    assert.match(code, /\.Record\(1, new Pop\(n\), new Stop\(\)\)/);
    assert.doesNotMatch(code, /Operation \w+ = new (?:Push|Pop)\(/);
});
