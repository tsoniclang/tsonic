import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import test from "node:test";
import { application, sdkTargets } from "../support/project.mjs";
import { run } from "../support/generated-program.mjs";

test("a moved union can be filled again and ended", () => {
    run(`function label(i: string): string | null { return "name" + i; }
export function main(): void {
    let a = label("1");
    const b = move(a);
    a = label("2");
    if (a === null || b === null || a !== "name2" || b !== "name1") throw new Error("transfer");
}`);
});

test("reading and copying a union preserve independent claims", () => {
    run(`function duplicate(x: string | int32 | null): string | int32 | null { return x.clone(); }
export function main(): void {
    const n = "7";
    const a: string | int32 | null = "name" + n;
    const b = duplicate(a);
    const c = b.clone();
    const d = duplicate(7);
    if (!is<string>(c) || c !== "name7" || !is<int32>(d) || d !== 7 || duplicate(null) !== null) throw new Error("copy");
}`);
});

test("union snapshots forward absence, empty records and nested owners with one evaluation and one end", () => {
    const code = run(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";
class Empty { constructor() {} }
class Ticket {
    value: int32 | string | null;
    log: Arc<Atomic<int32>>;
    constructor(log: Arc<Atomic<int32>>) { this.value = 17; this.log = log.clone(); }
    @drop end(this: mut<Ticket>): void { this.log.value.store(this.log.value.load() + 1); }
}
type Choice = Ticket | Empty | null;
type Row = { value: Choice };
function read(value: Choice): int32 {
    if (value === null) return 0;
    if (is<Empty>(value)) return 1;
    if (is<int32>(value.value)) return value.value;
    return -1;
}
function relay(value: Choice): int32 { return read(value); }
function field(row: Row): int32 { return relay(row.value); }
function clear(value: mut<Choice>): void { value = new Empty(); }
async function produce(log: owned<Arc<Atomic<int32>>>, fail: owned<boolean>): Task<Choice> {
    log.value.store(log.value.load() + 10);
    if (fail) throw new Error("produce");
    return new Ticket(log);
}
export async function main(): Task<void> {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    let row: Row = { value: null };
    if (field(row) !== 0 || relay(null) !== 0) throw new Error("absent");
    row.value = new Ticket(log);
    if (field(row) !== 17 || log.value.load() !== 0) throw new Error("premature end");
    clear(row.value);
    if (field(row) !== 1 || log.value.load() !== 1) throw new Error("replacement");
    if (relay(await produce(log.clone(), false)) !== 17) throw new Error("wait");
    try { relay(await produce(log.clone(), true)); throw new Error("expected failure"); }
    catch (error) { if (error.message !== "produce") throw move(error); }
    if (log.value.load() !== 22) throw new Error("evaluation or end");
}`);
    assert.match(code, /UnionLoan\.Snapshot\(row\._value\)/);
    assert.match(code, /Snapshot\(in [^)]+ source\) => source\.Tag switch\s*\{\s*0 => default,/);
    assert.match(
        code,
        /(global::Tsonic\.Generated\.UnionTag\.Ticket) => Of\(\1, Loan\.Snapshot\(source\.Data\.ticket\)\)/,
    );
    assert.doesNotMatch(code, /UnionLoan\.From\((?:global::Tsonic\.Runtime\.|(?:Tsonic)?Runtime\.)?Loan\.Snapshot\(/);
    assert.doesNotMatch(code, /global::Tsonic\.Runtime\.(?:Loan|UnionLoan)\.(?:Snapshot|Of|Index|Field)\(/);
});

test("confined union element loans use the checked index once and retained reads keep their descriptor", () => {
    const code = run(`type Item = string | int32 | boolean;
function position(count: mut<int32>, index: uint32): uint32 { count += 1; return index; }
function at(items: Item[], count: mut<int32>, index: uint32): int32 {
    const entry: borrow<Item> = items[position(count, index)];
    if (is<string>(entry)) return 1;
    if (is<boolean>(entry)) return 2;
    return entry;
}
function first(items: Slice<Item>): boolean {
    const head: borrow<Item> = items[0];
    return is<boolean>(head);
}
async function tick(): Task<void> {}
async function later(items: owned<Item[]>): Task<boolean> {
    const pending: borrow<Item> = items[0];
    await tick();
    return is<string>(pending);
}
export async function main(): Task<void> {
    let items: Item[] = ["s", true, 37];
    let count: int32 = 0;
    if (at(items, count, 2) !== 37 || count !== 1 || !first(items.slice(1))) throw new Error("read");
    try { at(items, count, 3); throw new Error("missing bound"); }
    catch (error) { if (error.message !== "The index is out of range") throw move(error); }
    if (count !== 2) throw new Error("bound selector");
    items = ["other", false, 41];
    if (at(items, count, 2) !== 41 || count !== 3 || !await later(move(items))) throw new Error("replacement or suspension");
}`);
    assert.match(code, /ref readonly \w+ entry = ref items\.At\(/);
    assert.match(code, /ref readonly \w+ head = ref items\.At\(/);
    assert.match(code, /Loan<Item> pending\b/);
    assert.doesNotMatch(code, /ref readonly \w+ pending = ref/);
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

test("a forwarded union remains protected through the return edge", () => {
    const code = run(`function name(n: string): string | null { return "row" + n; }
function forward(n: string): string | null { return name(n); }
export function main(): void {
    const value = forward("7");
    if (value === null || value !== "row7") throw new Error("forward");
}`);
    assert.match(code, /OptionalString Forward\(in Text n\)\s*\{\s*return Name\(n\);\s*\}/);
});

test("a union with only move-only payloads has no unreachable materialization tail", () => {
    const code = run(`function list(): int32[] | null { return [1]; }
export function main(): void {
    const items = list();
    if (items === null || items[0] !== 1) throw new Error("missing list");
}`);
    assert.match(code, /Read\((?:global::Tsonic\.Runtime\.)?UnionLoan loan\)/);
    assert.doesNotMatch(code, /result.Tag = loan.Tag/);
});

test("whole record ends share their policy, keep a partial constructor separate and deliver the last fault", () => {
    const code = run(
        `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { tick } from "./Clock";
async function leaf(log: owned<Arc<Atomic<int32>>>, n: owned<int32>): Task<void> {
    try { await tick(); }
    finally {
        log.value.store(log.value.load() * 10 + n);
        if (n === 2) { throw new Error("second"); }
        throw new Error("first");
    }
}
class Pair {
    a: Task<void>;
    b: Task<void>;
    constructor(log: Arc<Atomic<int32>>, partial: boolean) {
        this.a = leaf(log.clone(), 1);
        if (partial) { throw new Error("constructor"); }
        this.b = leaf(log.clone(), 2);
    }
}
function consume(pair: owned<Pair>): void {}
function finish(log: Arc<Atomic<int32>>, how: int32): void {
    const pair = new Pair(log, how === 0);
    if (how === 1) { consume(move(pair)); }
}
export function main(): void {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    for (let i: int32 = 0; i < 3; i += 1) {
        log.value.store(0);
        try { finish(log, i); throw new Error("missing"); }
        catch (e) { if (e.message !== "first") { throw move(e); } }
        if (log.value.load() !== (i === 0 ? 1 : 21)) { throw new Error("order"); }
    }
}`,
        true,
    );
    const shared = [
        ...code.matchAll(
            /struct ReleasePair(?:\([^)]*\))? : Items<Pair>[^]*?public static void End\((?:[^\n()]* executor, )?ref Pair value\)\s*\{([^]*?)\n        \}/g,
        ),
    ];
    assert.equal(shared.length, 1);
    const [, body] = shared[0];
    assert.match(body, /value\._b\.End\(\)[^]*value\._a\.End\(\)/);
    assert.match(body, /throw releaseError/);
    const calls = /CompilerServices\.ReleasePair\.End\((?:executor, )?ref /g;
    assert.ok(code.match(calls).length >= 2);
});

test("infallible fields share one whole end without failure guards", () => {
    const code = run(`import { drop } from "lang:classes";
class Part {
    text: string;
    constructor(s: string) { this.text = s; }
    @drop end(this: mut<Part>): void { this.text = ""; }
}
class Label {
    first: Part;
    second: Part;
    constructor(s: string) { this.first = new Part("a" + s); this.second = new Part("b" + s); }
}
function read(x: owned<Label>): string { return x.first.text + x.second.text; }
export function main(): void {
    if (read(new Label("x")) !== "axbx") { throw new Error("value"); }
}`);
    const methods = [...code.matchAll(/public static void End\(ref Label value\)\s*\{([^]*?)\n        \}/g)];
    assert.equal(methods.length, 1);
    assert.match(methods[0][1], /value\._second\.End\(\);\s*value\._first\.End\(\);/);
    assert.doesNotMatch(methods[0][1], /try |catch |releaseError/);
});

test("fault sites remain absent across many checks and a change of source", () => {
    const cwd = temporaryDirectory("fault paths ");
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    const checks = Array.from({ length: 260 }, () => "    sum += xs[i];");
    writeFileSync(
        join(cwd, "src/réad.ts"),
        `export function many(xs: int32[], i: uint32): int32 {
    let sum: int32 = 0;
${checks.join("\n")}
    return sum;
}`,
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { many } from "./réad";
function here(xs: int32[], i: uint32): int32 { return xs[i]; }
export function main(): void {
    const xs: int32[] = [1];
    if (many(xs, 0) !== 260 || here(xs, 0) !== 1) throw new Error("index");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const folder = join(cwd, "out/csharp/generated");
    const files = readdirSync(folder, { recursive: true }).filter(name => name.endsWith(".cs"));
    assert.ok(!files.includes("FaultSites.cs"));
    const code = files.map(file => readFileSync(join(folder, file), "utf8")).join("\n");
    assert.doesNotMatch(code, /FaultSites|\.ts:\d+:\d+|^\s*#line\b/m);
    assert.ok((code.match(/Fault\.At\(Messages\.Bounds\)/g) ?? []).length >= checks.length);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});

test("two checks on one line and an explicit throw stay catchable through cleanup without source locations", () => {
    const cwd = temporaryDirectory("fault origins ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function read(i: uint32, j: uint32): int32 {
    let xs: int32[] = [7];
    try { return xs[i] + xs[j]; }
    catch (error) { throw move(error); }
    finally { xs.push(1); }
}
function fail(): void {
    throw new Error("explicit");
}
export function main(): void {
    try { fail(); } catch (e) { }
    try { read(1, 0); } catch (e) { }
    try { read(0, 1); } catch (e) { }
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const folder = join(cwd, "out/csharp/generated");
    const code = readdirSync(folder, { recursive: true })
        .filter(name => name.endsWith(".cs"))
        .map(name => readFileSync(join(folder, name), "utf8"))
        .join("\n");
    assert.doesNotMatch(code, /^\s*#line\b/m);
    const read = code.match(/internal static int Read\(uint i, uint j\)\s*\{[^]*?\n    \}/)?.[0];
    assert.ok(read);
    assert.equal(read.match(/Fault\.At\(Messages\.Bounds\)/g)?.length, 2);
    assert.doesNotMatch(code, /FaultSites|\.AtThrow\(|\.ts:\d+:\d+/);
    assert.doesNotMatch(code, /catch \(Fault [^)]*\) when/);
    writeFileSync(
        join(cwd, "Probe.cs"),
        `using System;
namespace Tsonic.Generated;
using global::Tsonic.Runtime;
internal static class Probe {
    static Fault Read(uint i, uint j) {
        try { global::Tsonic.Generated.Main.Read(i, j); }
        catch (Fault f) when (f.Message == "The index is out of range" && f.Origin == null) {
            return f;
        }
        throw new Exception("missing fault");
    }
    static void Main() {
        bool explicitFault = false;
        try { global::Tsonic.Generated.Main.Fail(); }
        catch (Fault f) when (f.Message == "explicit" && f.Origin == null) {
            explicitFault = true;
        }
        if (!explicitFault) throw new Exception("missing explicit throw");
        var a = Read(1, 0);
        var b = Read(0, 1);
        if (ReferenceEquals(a, b)) throw new Exception("faults must remain distinct");
    }
}`,
    );
    const project = join(cwd, "Example.csproj");
    writeFileSync(
        project,
        readFileSync(project, "utf8").replace(
            "<OutputType>",
            "<StartupObject>Tsonic.Generated.Probe</StartupObject><OutputType>",
        ),
    );
    execFileSync("dotnet", ["run", "--project", project, "-c", "Release", ...sdkTargets(cwd)], { cwd, timeout: 60000 });
});

test("escaping and pending faults use the CLR exception while the handler binds its own value", () => {
    const code = run(`function at(xs: int32[], i: uint32): int32 { return xs[i]; }
function pending(xs: int32[], i: uint32): int32 {
    try { return at(xs, i); }
    finally { if (xs.len() !== 1) throw new Error("size"); }
}
export function main(): void {
    const xs: int32[] = [7];
    if (pending(xs, 0) !== 7) throw new Error("read");
    try { pending(xs, 1); }
    catch (e) { if (e.message === "The index is out of range") return; throw move(e); }
    throw new Error("missed error");
}`);
    const bodies = [...code.matchAll(/internal static int at\([^)]*\)\s*\{([\s\S]*?)\n    \}/g)];
    const at = bodies.find(match => match[1].includes("Fault.At("))[1];
    assert.doesNotMatch(at, /ErrorValue|try \{|finally \{/);
    assert.match(code, /try \{ return (?:global::Tsonic\.Generated\.)?@?\w+\.at\(xs, i\); \}\s*finally/);
    assert.match(code, /catch \(Fault (\w+)\)\s*\{\s*var e = (?:global::Tsonic\.Runtime\.)?ErrorValue\.Hold\(\1\);/);
});

test("600 union arms and two simultaneous wide fields use separate typed storage", () => {
    const names = Array.from({ length: 600 }, (_, i) => "Alt" + i);
    const classes = names
        .map(name => "class " + name + " implements Copy { n: int32; constructor() { this.n = 7; } }")
        .join("\n");
    const fields = Array.from({ length: 140 }, (_, i) => "n" + i);
    const values = fields.map((key, i) => key + ": " + i).join(", ");
    const code = run(
        `import { Copy } from "lang:capabilities";
${classes}
type All = ${names.join(" | ")};
export type Choice = { value: All };
function selected(item: All): boolean { return is<Alt599>(item); }
function check(row: Choice): boolean { return selected(row.value); }
export type Wide = { ${fields.map(n => n + ": int32").join("; ")} };
export type Both = { first: Wide; second: Wide };
export function main(): void {
    const a: Choice = { value: new Alt599() };
    if (!check(a) || selected(new Alt0())) throw new Error("read");
    let next = move(a);
    const saved = next.value.clone();
    if (!is<Alt599>(next.value) || !is<Alt599>(saved)) throw new Error("tag");
    next.value.n = 19;
    if (saved.n !== 7 || next.value.n !== 19) throw new Error("shared arm");
    const w: Wide = { ${values} };
    const pair: Both = { first: w.clone(), second: w.clone() };
    let other = pair.clone();
    other.second.n139 = 4;
    if (pair.second.n139 !== 139 || other.first.n139 !== 139 || other.second.n139 !== 4) throw new Error("copy");
}`,
        false,
        generated => {
            // A source loan would prevent replacement. Exercise the generated snapshot directly.
            const union = generated.match(
                /internal struct (All)[^{}]*\{\s*internal uint Tag;\s*internal Payload Data;\s*internal abstract class Payload/,
            )[1];
            const first = generated.match(/class Case(\d+) : Payload \{ internal Alt599 Item;/)[1];
            const second = generated.match(/class Case(\d+) : Payload \{ internal Alt0 Item;/)[1];
            return `using Tsonic.Generated;
using Tsonic.Runtime;
internal static class Probe {
    [System.Runtime.CompilerServices.ModuleInitializer]
    internal static void Check() {
        var value = new ${union} { Tag = ${first}U, Data = new ${union}.Payload.Case${first}() };
        value.Data.alt599._n = 41;
        var saved = UnionLoan.Snapshot(value);
        value = new ${union} { Tag = ${second}U, Data = new ${union}.Payload.Case${second}() };
        if (saved.Tag != ${first}U || saved.As<Alt599>()._n != 41 || UnionLoan.Snapshot(value).Tag != ${second}U)
            throw new System.Exception("lost indirect arm");
    }
}`;
        },
    );
    assert.match(code, /UnionLoan\.Snapshot\(row\._value\)/);
    assert.match(
        code,
        /(global::Tsonic\.Generated\.UnionTag\.Alt599) => Of\(\1, Loan\.From\(source\.Data, static p => ref p\.alt599\)\)/,
    );
    const payload = code.match(
        /internal abstract class Payload\s*\{\s*internal sealed class Case\d+ : Payload \{ internal Alt\d+ Item;[^]*?\n    \}/,
    )?.[0];
    assert.ok(payload);
    const arms = [
        ...payload.matchAll(
            /internal sealed class Case(\d+) : Payload \{ internal (Alt(\d+)) Item; \}\s+internal ref \2 alt\3 => ref \(\(Case\1\)this\).Item;/g,
        ),
    ].map(match => match[2]);
    assert.equal(arms.length, 600);
    assert.deepEqual(new Set(arms), new Set(names));
    assert.match(
        code,
        /public (Both)\(\) \{ data = new\(\); \}\s+internal readonly ref (Wide) _first => ref data\.Value\._first;\s+internal readonly ref \2 _second => ref data\.Value\._second;/,
    );
});

test("a single owned input moves to the call only after all failing inputs settle", () => {
    const code = run(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";
class Tick {
    ends: Arc<Atomic<int32>>;
    constructor(ends: Arc<Atomic<int32>>) { this.ends = ends.clone(); }
    @drop end(this: mut<Tick>): void { this.ends.value.store(this.ends.value.load() + 1); }
}
function mayFail(fail: boolean): int32 {
    if (fail) { throw new Error("before"); }
    return 1;
}
function saveFirst(item: owned<Arc<Tick>>, n: int32): void {
    if (n !== 1) { throw new Error("first"); }
}
function saveLast(n: int32, item: owned<Arc<Tick>>): void {
    if (n !== 1) { throw new Error("last"); }
}
function attempt(ends: Arc<Atomic<int32>>, first: boolean, fail: boolean): void {
    const item = new Arc<Tick>(new Tick(ends));
    if (first) { saveFirst(item.clone(), mayFail(fail)); }
    else { saveLast(mayFail(fail), item.clone()); }
}
export function main(): void {
    const ends = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    for (let i: int32 = 0; i < 4; i += 1) {
        const fail = i >= 2;
        try {
            attempt(ends, i === 0 || i === 2, fail);
            if (fail) { throw new Error("missing"); }
        } catch (e) { if (!fail || e.message !== "before") { throw move(e); } }
        if (ends.value.load() !== i + 1) { throw new Error("release"); }
    }
}`);
    const attempt = code.match(/internal static void attempt\([^]*?\n    \}/)?.[0];
    assert.ok(attempt);
    assert.match(
        attempt,
        /(@?\w+) = \w+\.clone\(\);[^]*?(?:global::Tsonic\.Generated\.)?@?\w+\.mayFail\(\w+\);[^]*?catch \(Fault\) \{ \1\.release\(\); throw; \}[^]*?(?:global::Tsonic\.Generated\.)?@?\w+\.saveFirst\(\1, @?\w+\);/,
    );
    assert.match(
        attempt,
        /else\s*\{[^]*?(@?\w+) = (?:global::Tsonic\.Generated\.)?@?\w+\.mayFail\(\w+\);\s*(?:global::Tsonic\.Generated\.)?@?\w+\.saveLast\(\1, \w+\.clone\(\)\);/,
    );
});

test("a local, a result and a tagged arm take a single copy directly", () => {
    const code = run(`class Row {
    name: string;
    constructor(name: string) { this.name = name.clone(); }
}
function label(row: Row): string { return row.name.clone(); }
function arm(row: Row): string | null { return row.name.clone(); }
export function main(): void {
    const row = new Row("ok");
    const local = row.name.clone();
    const tag = arm(row);
    if (local !== "ok" || label(row) !== "ok" || tag === null || tag !== "ok") throw new Error("copy");
}`);
    // The stored text is immutable, so one read of the field is the whole copy.
    assert.match(code, /local = row\.name;/);
    assert.match(code, /return row\.name;/);
    assert.match(code, /\.Payload \{ @string = row\.name \}/);
});

test("adjacent moves and clones preserve the hook order at the call and at scope exit", () => {
    run(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";
function mark(log: Arc<Atomic<int32>>, n: int32): void {
    log.value.store(log.value.load() * 10 + n);
}
class Mark {
    log: Arc<Atomic<int32>>;
    n: int32;
    constructor(log: Arc<Atomic<int32>>, n: int32) { this.log = log.clone(); this.n = n; }
    @drop end(this: mut<Mark>): void { mark(this.log, this.n); }
}
function f(x: owned<Arc<Mark>>, y: owned<Arc<Mark>>): void {
    mark(y.value.log, 9);
}
function g(x: owned<Arc<Mark>>, y: Arc<Mark>): void {
    mark(y.value.log, 9);
}
function moved(log: Arc<Atomic<int32>>): void {
    const x = new Arc<Mark>(new Mark(log, 1));
    const y = new Arc<Mark>(new Mark(log, 2));
    f(move(x), y.clone());
    mark(log, 8);
}
function lent(log: Arc<Atomic<int32>>): void {
    const x = new Arc<Mark>(new Mark(log, 1));
    const y = new Arc<Mark>(new Mark(log, 2));
    g(x.clone(), y);
    mark(log, 8);
}
export function main(): void {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    moved(log);
    if (log.value.load() !== 9182) { throw new Error("move and copy"); }
    log.value.store(0);
    lent(log);
    if (log.value.load() !== 9821) { throw new Error("copy and borrow"); }
}`);
});

test("closed union constants preserve the selected payload and optional absence", () => {
    run(`const message: string | int32 = "hi";
const number: int32 | string = 17;
const empty: null | string = null;
function check(x: string | int32): int32 {
    if (is<string>(x)) return x === "hi" ? 3 : 0;
    return x;
}
export function main(): void {
    if (check(message) !== 3 || check(number) !== 17 || empty !== null) throw new Error("arm");
}`);
});

test("a returned record field keeps its selected position across a wait", () => {
    run(`type Row = { value: int32, name: string };
function source(other: int32, n: int32): borrow<int32, n> { return n; }
function forward(n: int32): borrow<int32, n> { return source(7, n); }
function identity(input: string): borrow<string, input> { return input; }
function first(input: Row[]): borrow<string, input> { return input[0].name; }
async function later(n: int32): Task<int32> { return n; }
export async function main(): Task<void> {
    let n: int32 = 9;
    let rows: Row[] = [{value:n, name:"test"}];
    const nine: borrow<int32> = forward(n);
    const word: borrow<string> = first(rows);
    const changed = await later(n);
    const text: borrow<string> = identity(word);
    if (nine !== changed || text !== "test") throw new Error("retained loan");
}
`);
});

test("closed rows are inline through a result, a field and a nested row", () => {
    const code = run(`type Entry = { window: int32[3] };
function sum(data: Slice<int32>): int32 { return data[0]+data[1]; }
function build(n: int32): int32[3] { return [n,3,5]; }
function middle(data: int32[3]): int32 { return data[1]; }
export function main(): void {
    let a: int32[3] = build(4);
    let b: int32[3] = build(4);
    a[1] = 9;
    let record: Entry = {window:move(b)};
    record.window[0] = 7;
    let matrix: int32[2][2] = [[1,2],[3,4]];
    matrix[0][1] = 11;
    if (a[1] !== 9 || middle(record.window) !== 3 || sum(a.slice(0,2)) !== 13 ||
        record.window[0] !== 7 || matrix[0][1] !== 11) throw new Error("inline");
}
`);
    assert.match(code, /InlineArray\(3\)/);
    assert.match(code, /matrix\.Part\(\)\[\(int\)0U\]\.Part\(\)\[\(int\)1U\] = 11;/);
    assert.match(code, /int sum\((?:scoped )?global::System\.ReadOnlySpan<int> data\)/);
});

test("a slice across a wait keeps the same managed row", () => {
    const code = run(`async function later(n: int32): Task<int32> { return n; }
export async function main(): Task<void> {
    let data: int32[3] = [7,9,11];
    const xs = data.slice(1);
    const n = await later(9);
    if (xs[0] !== n || xs[1] !== 11) throw new Error("wait");
}
`);
    assert.match(code, /Slice<int>/);
    assert.doesNotMatch(code, /InlineArray\(3\)/);
});

test("replacing an inline element ends the displaced owner exactly once", () => {
    const code = run(`import { drop } from "lang:classes";
class Ticket {
    n: int32;
    constructor(n:int32) { this.n=n; }
    @drop end(this: mut<Ticket>): void { while (this.n === 0) {} this.n=0; }
}
export function main(): void {
    let row: Ticket[2] = [new Ticket(1),new Ticket(2)];
    row[1] = new Ticket(3);
    if (row[0].n + row[1].n !== 4) { throw new Error("bad value"); }
}
`);
    assert.match(code, /OwnedFixed</);
});

test("R7 and R10 retain a plain constant and omit fault tables", () => {
    const code = run(`function id(n:int32):int32 { return n; }
export function main():void { const n = id(3); }
`);
    assert.match(code, /\b3\b/);
    assert.doesNotMatch(code, /\bSiteBase\b|\bSiteCount\b|Sites0\(|<< 32/);
});

test("R11 omits an empty closure end action", () => {
    const code = run(`type Row = { points:int32 };
function add(n:int32): int32 {
    let total = n;
    let credit = (x:int32):void => { total += x; };
    credit(3);
    return total;
}
export function main():void {
    if(add(4)!==7) throw new Error("closure");
}
`);
    assert.doesNotMatch(code, /: PendingAction|Binding\.Local</);
});

test("fixed list groups lend the same values to a read span", () => {
    const code = run(`type Row = { count:int32 };
function sum(rows: Row[]): int32 {
    return rows[0].count + rows[1].count;
}
export function main():void {
    let rows:Row[] = [{count:2},{count:5}];
    rows[1].count = 9;
    let values:int32[] = [2,7,5];
    values[0] = 4;
    const part = values.slice(1,3);
    if (sum(rows)!==11 || part[1]!==5 || values[0]!==4) throw new Error("array");
}
`);
    assert.match(code, /ReadOnlySpan</);
    assert.match(code, /(Row)\[\] \w+ = new \1\[2\];/);
});

test("value-only growth and removal preserve order and the displaced values", () => {
    const code = run(`import { replace } from "common:ownership";
export function main():void {
    let values:int32[] = [7,2];
    values.reserve(20);
    values.insert(1,3);
    replace(values[0],2);
    const removed = values.remove(1);
    values.push(8);
    const final = values.pop();
    if (removed !== 3 || values.len() !== 2 || values[0] !== 2 || final === null || final !== 8) throw new Error("list");
}
`);
    assert.match(code, /ListBlock<int, PlainItems<int>> values = /);
    // This literal is built incrementally. The dense aggregate path is covered by the counted range test.
    assert.match(code, /(\w+)\.Add\(7\);\s*\1\.Add\(2\);/);
});

test("one read input accepts both a counted buffer and a fixed array", () => {
    const code = run(`function head(x: int32[]): int32 { return x[0]; }
function add(x: mut<int32[]>): void { x.push(9); }
export function main():void {
    let data:int32[] = []; add(data);
    let y:int32[] = [4,5]; let k:int32 = 0;
    for (const i of y) k += i;
    if(head(data)!==k || head(y)!==4) throw new Error("calls");
}`);
    assert.match(code, /int head\((?:global::Tsonic\.Runtime\.)?Slice<int> x\)/);
    assert.match(code, /ListBlock<int,/);
    assert.match(code, /int\[\]/);
    assert.match(code, /for \(uint \w+ = 0; \w+ < \(uint\)y\.Length; \w+\+\+\)/);
    assert.doesNotMatch(code, /\bdata\.End\(\)/);
});

test("a call that cannot wait returns an ended job and the computed result", () => {
    const code = run(`async function seed():Task<int32> { return 5; }
async function nested():Task<int32> { const n = await seed(); return n+1; }
export async function main():Task<void> { const a = await nested(); if (a!==6) throw new Error("await"); }`);
    // HLD 05 section 2: a task that cannot wait returns a ready owned outcome; ready calls do not spread over bodies.
    assert.match(code, /internal static Job<int, [^\n]+> seed\(\)\s*\{[^}]*Task\.FromResult\(/);
    assert.match(code, /(?:global::Tsonic\.Generated\.)?@?\w+\.seed\(\);/);
    assert.match(code, /\.Wait\(ref flow\)/);
    assert.match(code, /\.Start\(Run\(\), flow\)/);
    assert.doesNotMatch(code, /new Execution</);
    // A body that waits gets the executor of its caller, which closes it.
    assert.match(code, /(?:global::Tsonic\.Generated\.)?@?\w+\.nested\(executor\);/);
    assert.doesNotMatch(code, /await .*\.Wait\(this\)/);
    for (const name of ["seed", "nested", "main"]) {
        const body = code.match(new RegExp("internal static Job<[^\\n]*> " + name + "\\([^]*?\\n    \\}"))?.[0];
        assert.ok(body, name);
        assert.doesNotMatch(body, /Job<[^;\n]*> @?\w+ = default!|\b@?\w+\.End\(\);/);
    }
});

test("R7 R12 keep function, argument and local spelling and pass scalar literals directly", () => {
    const code = run(`function doWork(event:int32, taskID:int32): int32 {
    let totalScore = event + taskID;
    let v3 = totalScore + 4;
    return v3;
}
export function main():void {
    const result = doWork(3, 5);
    if (result !== 12) throw new Error("names");
}`);
    assert.match(code, /int doWork\(int @event, int taskID\)/);
    assert.match(code, /\btotalScore =/);
    assert.match(code, /\bv3 =/);
    assert.match(code, /(?:global::Tsonic\.Generated\.)?@?\w+\.doWork\(3, 5\)/);
});

test("R5 R6 switch on the saved input and keep the leading loop guard", () => {
    const code = run(`function action(x:int32):int32 {
    switch(x) {
        case 1: return 2;
        case 3: return 4;
        default: return 7;
    }
}
function count(n:int32):int32 {
    let i:int32 = 0;
    while (i<n) i++;
    return i;
}
export function main():void {
    if (action(3)!==4 || count(3)!==3) throw new Error("branch");
}
`);
    assert.match(code, /switch \(x\)\s*\{/);
    assert.match(code, /while \(.*i < n/);
    assert.doesNotMatch(code, /else \{\s*\}/);
});

test("R5 the default arm and continue at a trailing test keep their order", () => {
    const code = run(`function choose(n:int32):int32 {
    switch(n) { case 3:return 11; case 4:return 13; case 8:return 15; default:return 17; }
}
function total(n:int32):int32 {
    let answer:int32=0;
    let i:int32=0;
    do {
        i++;
        if(i===2) continue;
        answer+=choose(i);
    } while(i<n);
    return answer;
}
export function main():void {
    if(total(4)!==41 || total(0)!==17 || choose(8)!==15) throw new Error("wrong");
}
`);
    assert.match(code, /case 8:\s*return 15;/);
    assert.doesNotMatch(code, /UnreachableException|\bbreak;/);
    assert.match(code, /\}\s*while \(.*i < n/);
});

test("R1 R12 a typed constructor and methods preserve the value receiver", () => {
    const code = run(`class Ticket {
    numberID: int32;
    constructor(n: int32) { this.numberID = n; }
    read(): int32 { return this.numberID; }
    increment(this: mut<Ticket>, extra: int32): void { this.numberID += extra; }
}
export function main():void {
    let t = new Ticket(7);
    t.increment(4);
    if(t.read()!==11) throw new Error("member");
}
`);
    assert.match(code, /internal struct Ticket(?:_\d+)?\s/);
    assert.match(code, /internal Ticket(?:_\d+)?\(int n\)/);
    assert.match(code, /internal readonly int read\(\)/);
    assert.match(code, /ref this\.numberID/);
    assert.match(code, /new Ticket(?:_\d+)?\(7\)/);
    assert.match(code, /t\.increment\(4\)/);
    assert.match(code, /t\.read\(\)/);
});

test("product methods see constants and generated patterns do not shadow authored names", () => {
    const code = run(`const extra: int32 = 11;
class Action {
    value: int32;
    constructor(n: int32) { this.value = n; }
    total(): int32 { return this.value + extra; }
}
class Payload { value: int32; constructor(n: int32) { this.value = n; } }
function widen(arm: owned<Action | Payload>): Action | Payload | null { return move(arm); }
export function main():void {
    const a = widen(new Action(5));
    const b = widen(new Payload(7));
    if (!is<Action>(a) || a.total() !== 16 || !is<Payload>(b) || b.value !== 7) throw new Error("scope");
}`);
    assert.match(code, /internal struct Action\s/);
    assert.match(code, /internal const int Extra = 11;/);
    assert.match(code, /return this\._value \+ Extra;/);
    // A test and the reads behind it name the tag and the arm; no pattern introduces a name.
    assert.match(code, /a\.Tag is not UnionTag\.Action\b/);
    assert.match(code, /internal const uint Action = [1-9]\d*U;/);
    assert.match(code, /Tag = (?:global::Tsonic\.Generated\.)?UnionTag\.Payload\b/);
    assert.doesNotMatch(code, /\.Tag is (?:not )?\d+U|\bTag = \d+U/);
    assert.match(code, /a\.Data\.action\.Total\(\)/);
    assert.doesNotMatch(code, /sealed class Storage/);
});

test("a list read projected into a managed range keeps both array and counted owners", () => {
    const code = run(`import { join } from "common:text";
function listed(values: Slice<string>): string { return values.join(":"); }
function describe(inputs: string[]): string { return listed(inputs); }
export function main(): void {
    let growing: string[] = [];
    growing.push("a");
    growing.push("b");
    const fixed: string[] = ["x", "y"];
    if (describe(growing) !== "a:b" || describe(fixed) !== "x:y") throw new Error("range");
}`);
    assert.match(code, /\.Adopt\(\[\]\)/);
    assert.match(code, /describe\(Slice<Text> inputs\)/);
    assert.match(code, /describe\(growing\.Part\(\)\)/);
    assert.match(code, /describe\(new Slice<(?:global::Tsonic\.Runtime\.)?Text>\(@fixed, \(uint\)@fixed\.Length\)\)/);
});

test("anonymous carriers reserve declared siblings and bounded names survive widening", () => {
    const long = "字".repeat(110);
    const classes = ["Position", "OptionalPosition", "A", "B", "C", "D", "E", long].map(
        name => `class ${name} { n: int32; constructor(n: int32) { this.n = n; } }`,
    );
    const code = run(`${classes.join("\n")}
function choose(flag: boolean): Position | null { return flag ? new Position(7) : null; }
function widen(item: owned<A | B | C>): A | B | C | D { return move(item); }
function other(item: owned<A | B | C>): A | B | C | E { return move(item); }
function lengthy(): ${long} | null { return new ${long}(11); }
export function main(): void {
    const authored = new OptionalPosition(3);
    const result = choose(true);
    if (result === null || result.n + authored.n !== 10) throw new Error("position");
    const first = widen(new B(5));
    const second = other(new C(9));
    if (!is<B>(first) || first.n !== 5 || !is<C>(second) || second.n !== 9) throw new Error("widen");
    const value = lengthy();
    if (value === null || value.n !== 11) throw new Error("wide");
}`);
    assert.match(code, /struct OptionalPosition\b/);
    assert.match(code, /struct OptionalPosition_[2-9]\d*\b/);
    assert.match(code, /\.Data\.position(?:_\d+)?\b/);
    assert.match(code, /struct AOrBOrCOrMore\b/);
    assert.match(code, /struct AOrBOrCOrMore_2\b/);
    assert.match(code, /struct Optional字{88}(?!字)/u);
});

test("stable initializers borrow fields and both arms of a choice, but changing places keep a copy", () => {
    const code = run(`class Request {
    value: string;
    constructor(value: string) { this.value = value; }
}
function matches(left: Request, right: Request, first: boolean, expected: string): boolean {
    const field = left.value;
    const selected = first ? left.value : right.value;
    return field === "one" && selected === expected;
}
function snapshot(s: string): boolean {
    let owner = new Request(s);
    const saved = owner.value;
    owner.value = "later";
    return saved === "one";
}
export function main(): void {
    const one = new Request("one");
    const two = new Request("two");
    if (!matches(one, two, true, "one") || !matches(one, two, false, "two") || !snapshot("one")) {
        throw new Error("initializer");
    }
}`);
    assert.match(code, /ref readonly \S+ field = ref left\.\w+;/);
    assert.match(code, /ref readonly \S+ selected = ref \(first \? ref left\.\w+ : ref right\.\w+\);/);
    assert.doesNotMatch(code, /ref readonly \S+ saved = ref owner\./);
});

test("a terminating type case has no extra block or jump to the end", () => {
    const code = run(`function choose(n: int32 | boolean | null): int32 {
    switch (n) {
        case is<int32>: return 11;
        case is<boolean>: return 22;
        default: return 33;
    }
}
export function main(): void {
    if (choose(1) !== 11 || choose(true) !== 22 || choose(null) !== 33) {
        throw new Error("type cases");
    }
}`);
    assert.doesNotMatch(code, /return (?:11|22|33);\s*(?:\}\s*)?goto /);
    assert.doesNotMatch(code, /\{\s*return (?:11|22|33);\s*\}/);
});

test("a successful narrowing binds one payload on a branch and after an early exit", () => {
    const code = run(`class Point {
    x: int32;
    y: int32;
    constructor(x: int32, y: int32) { this.x = x; this.y = y; }
}
function sum(point: Point | null): int32 {
    if (point === null) return 0;
    return point.x + point.y;
}
function difference(point: Point | null): int32 {
    if (is<Point>(point)) return point.x - point.y;
    return 0;
}
export function main(): void {
    const point: Point | null = new Point(20, 3);
    if (sum(point) !== 23 || difference(point) !== 17 || sum(null) !== 0 || difference(null) !== 0)
        throw new Error("narrowing");
}`);
    for (const method of ["Sum", "Difference"]) {
        const body = code.split(`int ${method}(`)[1].split("\n    }")[0];
        assert.equal(body.match(/\.As<Point>\(\)|\.Data\.point\b/g)?.length, 1, body);
        assert.match(body, /ref readonly Point \w+ = ref /);
    }
});

test("passing absence to a read does not allocate a cell for the empty union", () => {
    const code = run(`function present(value: string | null): boolean { return value !== null; }
export function main(): void {
    if (present(null) || !present("text")) throw new Error("absent read");
}`);
    assert.doesNotMatch(code, /Loan\.Of\(new Cell<\w+>\(default/);
    assert.match(code, /Present\(default(?:\(UnionLoan\))?\)/);
});

test("an ordered cleanup suffix preserves a moved result and runs after the explicit prefix on failure", () => {
    const code = run(`import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { drop } from "lang:classes";
class Mark {
    id: int32;
    log: Arc<Atomic<int32>>;
    constructor(log: Arc<Atomic<int32>>, id: int32) { this.id = id; this.log = log.clone(); }
    @drop end(this: mut<Mark>): void { this.log.value.store(this.log.value.load() * 10 + this.id); }
}
function check(fail: boolean): void { if (fail) throw new Error("failed"); }
function build(log: Arc<Atomic<int32>>, fail: boolean): Mark {
    const outer = new Mark(log, 1);
    const result = new Mark(log, 2);
    check(fail);
    check(false);
    return move(result);
}
export function main(): void {
    const log = new Arc<Atomic<int32>>(new Atomic<int32>(0));
    try { build(log, true); } catch (e) { if (e.message !== "failed") throw move(e); }
    if (log.value.load() !== 21) throw new Error("wrong order");
    log.value.store(0);
    {
        const kept = build(log, false);
        if (log.value.load() !== 1 || kept.id !== 2) throw new Error("premature end");
    }
    if (log.value.load() !== 12) throw new Error("double end");
}`);
    assert.match(code, /finally/);
});

test("physical releases after a transfer preserve returned rows, early absence and failures", () => {
    const code = run(`type Item = { number: int32 };
class Rows {
    items: Item[];
    constructor(n: int32) { this.items = [{ number: n }]; }
}
function item(rows: Rows): borrow<Item, rows> { return rows.items[0]; }
function checkRows(fail: boolean): void { if (fail) throw new Error("failed"); }
function collectRows(mode: int32): Rows | null {
    let chosen = new Rows(13);
    checkRows(mode === 1);
    if (mode === 2) return null;
    const extra = new Rows(18);
    checkRows(mode === 3);
    if (mode === 4) return move(extra);
    return move(chosen);
}
export function main(): void {
    for (let i: int32 = 0; i < 5; i += 1) {
        try {
            const result = collectRows(i);
            if (i === 1 || i === 3) throw new Error("missing failure");
            if (result === null) {
                if (i !== 2) throw new Error("missing result");
            } else if (item(result).number !== (i === 4 ? 18 : 13)) throw new Error("lost value");
        } catch (error) {
            if (error.message !== "failed" || (i !== 1 && i !== 3)) throw move(error);
        }
    }
}`);
    const body = code.match(/internal static [^\n]+ CollectRows\(int mode\)[\s\S]*?\n    \}/)?.[0];
    assert.ok(body, "missing row factory");
    assert.equal(body.match(/\bfinally\b/g)?.length, 1);
    assert.match(body, /Rows extra = default;[\s\S]*?try[\s\S]*?extra = new Rows\(18\)/);
    assert.match(body, /finally[\s\S]*?extra\.End\(\);[\s\S]*?chosen\.End\(\);/);
    assert.doesNotMatch(body, /catch \([^)]*Fault/);
});

test("absent literals in calls and stores need no temporary homes", () => {
    const code = run(`type NumberRow = { count: int32 };
type Option = NumberRow | null;
class Slot {
    current: Option;
    constructor() { this.current = { count: 5 }; }
}
function score(row: Option): int32 { if (row === null) return 0; return row.count; }
function choose(keep: boolean, row: NumberRow): Option {
    if (!keep) return null;
    return row.clone();
}
export function main(): void {
    let slot = new Slot();
    if (score(slot.current) !== 5 || score(null) !== 0) throw new Error("initial");
    slot.current = null;
    if (score(slot.current) !== 0) throw new Error("missing");
    const row: NumberRow = { count: 17 };
    if (score(choose(false, row)) !== 0 || score(choose(true, row)) !== 17) throw new Error("choice");
}`);
    assert.match(code, /internal static \w+ Absent => default;/);
    assert.match(code, /return \w+\.Absent;/);
    assert.doesNotMatch(code, /\bbyte \w+ = 0;/);
});

test("a protected scope still installs a replacement before the next read", () => {
    run(`class Group {
    items: int32[];
    constructor(value: int32) { this.items = [value]; }
}
function add(group: Group, next: Group): Group {
    return new Group(group.items[0] + next.items[0]);
}
function value(change: boolean): int32 {
    let group = new Group(13);
    if (change) {
        group = add(group, new Group(5));
    }
    const saved = group.items[0];
    group = add(group, new Group(2));
    return saved + group.items[0];
}
export function main(): void {
    if (value(true) !== 38 || value(false) !== 28) throw new Error("missed replacement");
}`);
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
