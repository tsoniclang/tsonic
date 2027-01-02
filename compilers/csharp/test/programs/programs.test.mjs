import { application, markedSource, moduleSource, sdkTargets } from "../support/project.mjs";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import test from "node:test";

test("compile and run a scalar call and branch from another directory", () => {
    const root = temporaryDirectory("csharp project ");
    const cwd = join(root, "app");
    mkdirSync(join(cwd, "src"), { recursive: true });
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function invert(value: boolean): boolean {
    if (value) return false;
    return true;
}
export function main(): void {
    let flag = true;
    flag = invert(flag);
    while (flag) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const output = join(cwd, "out/csharp");
    const code = markedSource(cwd);
    assert.doesNotMatch(code, /^\s*#line\b/m);
    assert.match(code, /if \(/);
    const publish = join(root, "publish");
    execFileSync(
        "dotnet",
        ["publish", join(cwd, "Example.csproj"), "-p:PublishAot=true", "-c", "Release", "-o", publish],
        { cwd: root },
    );
    execFileSync(join(publish, "Example"), [], { cwd: root, timeout: 10000 });
});

test("a record is passed by value with its fields in checked layout order", () => {
    const cwd = temporaryDirectory("csharp record ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `type Pair = { left: int32, right: int32 };
function difference(value: Pair): int32 { return value.left - value.right; }
export function main(): void {
    const p: Pair = { right: 5, left: 8 };
    while (difference(p) !== 3) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const base = join(cwd, "out/csharp");
    assert.match(moduleSource(cwd), /internal int _left;\s+internal int _right;/);
    execFileSync("dotnet", ["run", "--project", join(cwd, "Example.csproj"), ...sdkTargets(cwd)], {
        cwd,
        timeout: 30000,
    });
});

test("checked arithmetic follows the handler and a finalizer error replaces a result", () => {
    const cwd = temporaryDirectory("csharp control ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { add as checkedAdd } from "common:checked";
function result(x: int8, replace: boolean): int8 {
    try {
        return checkedAdd(x, 1);
    } catch {
        return 42;
    } finally {
        if (replace) throw new Error("17");
    }
}
export function main(): void {
    if (result(127, false) !== 42 || result(5, false) !== 6) throw new Error("checked");
    let replaced = false;
    try { result(127, true); }
    catch (error) { replaced = error.message === "17"; }
    if (!replaced) throw new Error("replacement");
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const base = join(cwd, "out/csharp");
    const output = JSON.parse(readFileSync(join(base, "manifest.json"), "utf8"));
    assert.equal(output.profile, "net11.0");
    execFileSync("dotnet", ["run", "--project", join(cwd, "Example.csproj"), ...sdkTargets(cwd)], {
        cwd,
        timeout: 30000,
    });
});

test("a constructor, a local loan and a move preserve native identity and contents", () => {
    const cwd = temporaryDirectory("csharp owner ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { drop, reference } from "lang:classes";
class Mark {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop close(this: mut<Mark>): void { this.n = 0; }
}
@reference
class Box {
    value: int32;
    private readonly mark: Mark;
    constructor(value: int32) { this.value = value; this.mark = new Mark(value); }
}
function change(x: mut<Box>): void { x.value += 1; }
export function main(): void {
    let a = new Box(13);
    change(a);
    const b = move(a);
    while (b.value !== 14) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const base = join(cwd, "out/csharp");
    const code = moduleSource(cwd);
    assert.match(code, /\.Take\(\)/);
    assert.match(code, /finally \{ \w+\.ReleaseBox\.End\(ref b\); \}/);
    execFileSync("dotnet", ["run", "--project", join(cwd, "Example.csproj"), ...sdkTargets(cwd)], {
        cwd,
        timeout: 30000,
    });
});

test("a user hook receives the original storage on ordinary and exceptional exits", () => {
    const cwd = temporaryDirectory("csharp hook ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { drop } from "lang:classes";
class Count {
    seen: mut<int32>;
    constructor(target: mut<int32>) { this.seen = target; }
    @drop end(this: mut<Count>): void { this.seen += 1; }
}
export function main(): void {
    let n: int32 = 0;
    try {
        const x = new Count(n);
        throw new Error("close");
    } catch {}
    while (n !== 1) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const base = join(cwd, "out/csharp");
    execFileSync("dotnet", ["run", "--project", join(cwd, "Example.csproj"), ...sdkTargets(cwd)], {
        cwd,
        timeout: 30000,
    });
});

test("zero in an optional integer remains distinct from absence", () => {
    const cwd = temporaryDirectory("csharp union ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function value(present: boolean): int32 | null {
    if (present) return 0;
    return null;
}
export function main(): void {
    const x = value(true);
    const y = value(false);
    while (x === null || y !== null) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const base = join(cwd, "out/csharp");
    const code = moduleSource(cwd);
    assert.match(code, /internal static int\? Value\(bool present\)/);
    assert.doesNotMatch(code, /struct OptionalInt32\b/);
    execFileSync("dotnet", ["run", "--project", join(cwd, "Example.csproj"), ...sdkTargets(cwd)], {
        cwd,
        timeout: 30000,
    });
});

test("list mutation and lending use the same storage", () => {
    const cwd = temporaryDirectory("csharp list ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `export function main(): void {
    let values: int32[] = [7, 2];
    values.reserve(20);
    values.insert(1, 3);
    values.swap(0, 2);
    const removed = values.remove(1);
    const tail = values.slice(1);
    while (removed !== 3 || values.len() !== 2 || values[0] !== 2 || tail[0] !== 7) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("a copied text keeps its prefix as another owner grows", () => {
    const cwd = temporaryDirectory("csharp text ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { characterCount, byteCount, endsWith } from "common:text";
export function main(): void {
    let value = "𐀀" + "β";
    const old = value;
    value += "tail";
    while (value.characterCount() !== 6 || old.byteCount() !== 6 || !value.endsWith("tail") || old === value) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("spread, pop, skipped elements and a short rest", () => {
    const cwd = temporaryDirectory("csharp rest ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `export function main(): void {
    const source: int32[] = [1, 2];
    let values: int32[] = [...source, 3];
    const last = values.pop();
    const [first, , third = null, ...tail] = move(values);
    while (source.len() !== 2 || last === null || last !== 3 || first === null || first !== 1 || third !== null || tail.len() !== 0) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("positions, scalar decoding and UTF-8 through optional values", () => {
    const cwd = temporaryDirectory("csharp positions ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { trim, toBytes, fromBytes, find, code, offset16, offset8, at8, slice, end as last } from "common:text";
export function main(): void {
    const source = " β𐀀 ".trim();
    const bytes = source.toBytes();
    const roundtrip = fromBytes(bytes.slice(0));
    const at = source.find("𐀀");
    while (roundtrip === null || roundtrip !== source || at === null || source.offset16(at) !== 1 || (source.code(at) ?? 0) !== 65536) {}
    const text = " a😀b ".trim();
    const b = text.at8(5);
    const end = text.at8(6);
    if (b === null || end === null || text.offset8(b) !== 5 || text.offset16(b) !== 3 || text.offset8(end) !== text.offset8(text.last())) throw new Error("boundary");
    if (text.offset8(end) !== 6 || text.slice(b) !== "b" || "".at8(0) === null || text.at8(7) !== null) throw new Error("end");
    if (text.at8(2) !== null || text.at8(3) !== null || text.at8(4) !== null || text.at8(4294967295) !== null) throw new Error("interior");
    // A position is only an offset. The end of the other text is 3, and that is the place of "b" here.
    if (text.slice(source.last()) !== "b" || text.offset8(source.last()) !== 5) throw new Error("offset");
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("text list range copies survive shrinking and moving the source", () => {
    const cwd = temporaryDirectory("csharp split ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { trim, split, join } from "common:text";
export function main(): void {
    let parts = " x::😀:: ".trim().split("::");
    const joined = parts.join(",");
    const last = parts.pop();
    parts.resize(1, "");
    const first = parts.remove(0);
    while (first !== "x" || joined !== "x,😀," || last === null || last !== "" || parts.len() !== 0) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("dynamic errors freeze a message that can be read twice", () => {
    const cwd = temporaryDirectory("csharp error ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function fail(text: string): void {
    throw new Error(text + "!");
}
export function main(): void {
    try { fail("test"); }
    catch (error) {
        const first = error.message;
        while (first !== "test!" || first !== error.message) {}
    }
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("a weak upgrade holds the original payload and a guard releases its lock", () => {
    const cwd = temporaryDirectory("csharp sharing ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Mutex } from "common:mutex";
export function main(): void {
    const owner = new Arc<int32>(7);
    const weak = owner.downgrade();
    const kept = weak.upgrade();
    const counter = new Atomic<int32>(0);
    const mutex = new Mutex<int32>(3);
    const ready = new Mutex<boolean>(true);
    {
        let guard = ready.lock();
        if (!guard.value) throw new Error("second lock specialization");
    }
    {
        let guard = mutex.lock();
        guard.value = 5;
    }
    {
        let guard = mutex.lock();
        counter.store(guard.value);
    }
    while (kept === null || kept.value !== 7 || counter.load() !== 5) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("map replacement transfers optional text owners through clear", () => {
    const cwd = temporaryDirectory("csharp map ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Map } from "common:collections";
export function main(): void {
    let table = new Map<int32, string>();
    table.set(1, "a");
    table.set(1, "b");
    const previous = table.replace(1, "c");
    const removed = table.remove(1);
    table.set(2, "d");
    table.clear();
    while (previous === null || previous !== "b" || removed === null || removed !== "c" || table.len() !== 0) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("named function values use the chosen implementation and pass inputs once", () => {
    const cwd = temporaryDirectory("csharp functions ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function add(x: int32): int32 { return x + 1; }
function subtract(x: int32): int32 { return x - 1; }
function apply(f: (x: int32) => int32, value: int32): int32 { return f(value); }
export function main(): void {
    const known: (x: int32) => int32 = add;
    const first = apply(add, 41);
    const second = apply(subtract, 43);
    const third = apply((x: int32) => x * 2, 21);
    while (third !== 42 || known(0) !== 1 || first !== 42 || second !== 42) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("a local arrow borrows its variable and an escaping arrow keeps its own copy", () => {
    const cwd = temporaryDirectory("csharp captures ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function saved(x: int32): () => int32 {
    return move(() => x);
}
export function main(): void {
    let count: int32 = 0;
    let increment = () => { count += 1; };
    increment();
    increment();
    const snapshot = count;
    const read = saved(snapshot);
    count += 2;
    while (read() !== 2 || count !== 4) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("one interface call site uses two concrete deliveries", () => {
    const cwd = temporaryDirectory("csharp deliveries ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `interface Sized { size(): int32; }
class First implements Sized {
    n: int32;
    constructor(n: int32) { this.n = n; }
    size(): int32 { return this.n; }
}
class Second implements Sized {
    n: int32;
    constructor(n: int32) { this.n = n; }
    size(): int32 { return this.n * 2; }
}
function read(value: Sized): int32 { return value.size(); }
export function main(): void {
    const first = new First(1);
    const second: Sized = new Second(3);
    while (read(first) !== 1 || read(second) !== 6) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("constant projections preserve sparse changes and zero rows are independent", () => {
    const cwd = temporaryDirectory("csharp constants ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function filled(): int32[7] {
    let result = new int32[7]();
    result[3] = 8;
    return move(result);
}
const data: int32[7] = filled();
const names: string[2] = ["left", "right"];
function at(i: uint32): int32 { return data[i]; }
export function main(): void {
    let rows = new int32[2][3]();
    rows[0][2] = 11;
    while (at(3) !== 8 || at(6) !== 0 || names[1] !== "right" || rows[1][2] !== 0) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("a checked read retains the original failure site and loads only once", () => {
    const cwd = temporaryDirectory("csharp read ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { byteCount } from "common:text";
function next(xs: int32[], i: uint32): int32 {
    return xs[i] + 1;
}
export function main(): void {
    const xs: int32[] = [41];
    while (next(xs, 0) !== 42) {}
    try { next(xs, 1); while (true) {} }
    catch (e) { while (e.message.byteCount() === 0) {} }
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    const source = moduleSource(cwd);
    const body = source.split(" int Next(")[1]?.split("\n    }")[0];
    assert.ok(body);
    // At tests the index and loads the element.
    assert.equal(body.match(/\bxs\.At\(i\)/g)?.length, 1);
    assert.doesNotMatch(body, /\.Element\(/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("lists retain record text and release shared handles once", () => {
    const cwd = temporaryDirectory("csharp records ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Arc } from "common:arc";
type RecordItem = { name: string, n: int32 };
export function main(): void {
    let records: RecordItem[] = [];
    let name = "ab";
    name += "cd";
    records.push({ name, n: 7 });
    let items: Arc<int32>[] = [new Arc<int32>(3), new Arc<int32>(5)];
    const held = items[1].clone();
    items.clear();
    const item = records.remove(0);
    while (held.value !== 5 || item.name !== "abcd" || item.n !== 7) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("read union loans retain the original member through widening and common fields", () => {
    const cwd = temporaryDirectory("csharp loans ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `class A { x: int32; constructor(n: int32) { this.x = n; } }
class B { y: int32; x: int32; constructor(n: int32) { this.y = 1; this.x = n; } }
function either(a: A): borrow<A | B, a> { return a; }
function read(item: A | B): int32 { return item.x; }
export function main(): void {
    const first = new A(41);
    const second = new B(42);
    while (read(either(first)) !== 41 || read(second) !== 42) {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("retained union conversions move a single active payload and map misses supply null", () => {
    const cwd = temporaryDirectory("csharp retained ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Map } from "common:collections";
function widen(value: owned<string | null>): string | int32 | null { return move(value); }
export function main(): void {
    let table = new Map<int32, string>();
    table.set(1, "a" + "b");
    const one: int32 = 1;
    const two: int32 = 2;
    const presentValue = table.get(one);
    const current: borrow<string | null> = presentValue;
    const absentValue = table.get(two);
    const missing: borrow<string | null> = absentValue;
    while (current === null || current !== "ab" || missing !== null) {}
    const result = widen(table.remove(1));
    while (!is<string>(result) || result !== "ab") {}
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("return storage survives a finalizer and a replacement error takes precedence", () => {
    const cwd = temporaryDirectory("csharp pending ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function choose(override: boolean, value: string): string {
    try { return value + " one"; }
    finally { if (override) throw new Error(value + " two"); }
}
export function main(): void {
    if (choose(false, "a") !== "a one") throw new Error("pending");
    let replacement = "";
    try { choose(true, "b"); throw new Error("missed"); }
    catch (error) { replacement = error.message; }
    if (replacement !== "b two") throw new Error("replacement");
}
`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("fixed scalar storage uses up to 256 inline places and a managed array beyond", () => {
    const cwd = temporaryDirectory("fixed storage ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `export function main(): void {
    let empty = new int32[0]();
    let local = new int32[4]();
    let edge = new int32[256]();
    let over = new int32[257]();
    local[1] = 19;
    edge[255] = local[1];
    over[256] = edge[255];
    if (empty.slice(0).len() !== 0 || over[256] !== 19) throw new Error("extent");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 30000 });
    const code = moduleSource(cwd);
    for (const count of [4, 256]) {
        assert.ok(code.includes(`Fixed<int, V${count}<int>>`));
    }
    assert.match(code, /ListBlock<int, PlainItems<int>>/);
    assert.doesNotMatch(code, /V257<int>/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 60000 });
});

test("generated loops and cleanup build without warnings in a strict project", () => {
    const cwd = temporaryDirectory("clean control flow ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function value(n: int32): int32 {
    let i: int32 = 0;
    try {
        while (i < n) {
            i += 1;
            if (i === 2) continue;
            if (i === 4) return i;
        }
    } finally { i += 1; }
    return i;
}
function nested(count: int32): int32 {
    let seen: int32 = 0;
    rows: for (let row: int32 = 0; row < count; row += 1) {
        for (let col: int32 = 0; col < count; col += 1) {
            if (row === 3) break rows;
            if (col === 2) continue rows;
            seen += 1;
        }
    }
    return seen;
}
function traversal(): int32 {
    let total: int32 = 0;
    const items = [1, 2, 3];
    columns: for (const item of items) {
        for (const inner of items) {
            if (item === 2) break columns;
            total += inner;
        }
    }
    return total;
}
export function main(): void {
    if (nested(5) !== 6 || traversal() !== 6) throw new Error("labels");
    if (value(6) !== 4 || value(1) !== 2) throw new Error("flow");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 30000 });
    const code = moduleSource(cwd);
    assert.match(code, /goto rows;/);
    assert.match(code, /goto rows_\d+;/);
    assert.match(code, /goto columns;/);
    for (const [, label] of code.matchAll(/\b(L\d+_\w+|finish\d+): ;/g)) {
        assert.ok(code.includes("goto " + label + ";"));
    }
    execFileSync("dotnet", ["build", "Example.csproj", "-warnaserror", "-m:1", ...sdkTargets(cwd)], {
        cwd,
        timeout: 85000,
    });
    execFileSync("dotnet", ["bin/Debug/net11.0/Example.dll"], { cwd, timeout: 10000 });
});

test("nested local iteration returns early and break propagates generator cleanup failure", () => {
    const cwd = temporaryDirectory("nested iteration ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Sequence } from "lang:sequences";
function* pair(): Sequence<int32> { yield 1; yield 2; }
function nested(): int32 {
    for (let i: int32 = 0; i < 3; i += 1) {
        for (const value of pair()) if (i === 1) return value;
    }
    return 0;
}
function* guarded(): Sequence<int32> {
    try { yield 1; } finally { throw new Error("close"); }
}
export function main(): void {
    if (nested() !== 1) throw new Error("inner return");
    try { for (const value of guarded()) { break; } }
    catch (e) { if (e.message === "close") return; }
    throw new Error("missing cleanup failure");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 30000 });
    assert.match(moduleSource(cwd), /\.MoveNext\(out value\)/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 65000 });
});

test("right shifts distinguish signed and logical modes at the selected width", () => {
    const cwd = temporaryDirectory("csharp right shifts ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `function shifts(n: int32): void {
    if ((n >> 1) !== -1 || (n >>> 1) !== 2147483647) throw new Error("right shift");
}
export function main(): void { shifts(-2); }`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 30000 });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", ...sdkTargets(cwd)], { cwd, timeout: 30000 });
});

test("dense fixed rows preserve initializer effects and outer continues survive protected yield", () => {
    const cwd = temporaryDirectory("fixed and reader ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { Sequence } from "lang:sequences";
class Counter {
    value: int32;
    constructor() { this.value = 0; }
    next(this: mut<Counter>): int32 {
        this.value += 1;
        return this.value;
    }
}
function check(flag: boolean): void {
    let counter = new Counter();
    const dense = [3, 5, 7];
    const values = [counter.next(), flag ? counter.next() + counter.next() : 0, counter.next()];
    if (dense[1] !== 5 || values[0] !== 1) throw new Error("first");
    if (values[1] !== (flag ? 5 : 0) || values[2] !== (flag ? 4 : 2)) throw new Error("order");
}
function* generate(count: owned<int32>): Sequence<int32> {
    passes: for (let i: int32 = 0; i < count; i += 1) {
        try {
            if (i === 2) throw new Error("caught");
            yield i;
            if (i === 1) continue passes;
        } catch {
            continue passes;
        }
        yield 10;
    }
}
export function main(): void {
    check(true);
    check(false);
    let total: int32 = 0;
    for (const item of generate(4)) total += item;
    if (total !== 24) throw new Error("reader");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 90000 });
    const code = moduleSource(cwd);
    assert.match(code, /Fixed<int, V3<int>>\.Create\(\[3, 5, 7\]\)/);
    assert.match(code, /for \(int i = 0; i < count; i\+\+\)/);
    assert.equal(code.match(/\bcontinue;/g)?.length, 2);
    assert.doesNotMatch(code, /goto passes;/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "-c", "Release", ...sdkTargets(cwd)], {
        cwd,
        timeout: 90000,
    });
});
