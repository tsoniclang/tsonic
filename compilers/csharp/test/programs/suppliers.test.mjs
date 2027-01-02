import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import test from "node:test";
import { application, moduleSource, sdkTargets } from "../support/project.mjs";

function run(source) {
    const cwd = temporaryDirectory("csharp suppliers ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(join(cwd, "src/main.ts"), source);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const code = moduleSource(cwd);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
        cwd,
        timeout: 30000,
    });
    return code;
}

test("R17 a sole callable goes directly through its saved binding with different environments", () => {
    const code = run(`
function saved(n: int32): (x: int32) => int32 { return move((x: int32) => n + x); }
function apply(f: (x: int32) => int32, x: int32): int32 { return f(x); }
function answer(): int32 { return 42; }
function invoke(f: () => int32): int32 { return f(); }
export function main(): void {
    const first = saved(20);
    const second = saved(30);
    if (apply(first, 22) !== 42 || apply(second, 12) !== 42) throw new Error("environment");
    if (apply(first, 0) !== 20 || invoke(answer) !== 42) throw new Error("sole");
}`);
    // The step for a sole callable names its target and makes no choice.
    for (const [, step] of code.matchAll(/internal static int D\d+\([^)]*\)\s*\{([^]*?)\n    \}/g)) {
        assert.match(step, /^\s*return (?:global::Tsonic\.Generated\.)?@?\w+\.\w+\([^;]*\);\s*$/);
    }
    assert.match(code, /(?:global::Tsonic\.Generated\.)?@?\w+\.Answer\(/);
});

test("R17 mixed callable alternatives preserve evaluation and dispatch", () => {
    const code = run(`
function add(n: int32): int32 { return n + 1; }
function sub(n: int32): int32 { return n - 1; }
function apply(f: (n: int32) => int32): int32 { return f(40); }
export function main(): void {
    if (apply(add) !== 41 || apply(sub) !== 39) throw new Error("mixed");
}`);
    assert.match(code, /return f\.Invoke\(40\);/);
    assert.match(code, /class AddFunction : Function<int, int>/);
});

test("a guard reads a returned fixed array before clearing the temporary", () => {
    run(`function numbers(): int64[3] { return [0, 8, 2]; }
export function main(): void {
    if (numbers()[1] !== 8) throw new Error("cleared");
    if (numbers()[2] === 0) throw new Error("lost");
}`);
});

test("a read of a plain list before a wait has no local end or empty failure handler", () => {
    const code = run(`
function sum(row: int32[]): int32 {
    let total: int32 = 0;
    for (const item of row) total += item;
    return total;
}
function twice(n: int32): int32 { return n + n; }
function use(f: (n: int32) => int32, v: int32): int32 { return f(v); }
async function next(n: int32): Task<int32> { return n + 1; }
export async function main(): Task<void> {
    const n = sum([1, 2, 3]);
    if (use(twice, n) !== 12) throw new Error("known");
    if (await next(n) !== 7) throw new Error("wait");
}`);
    assert.doesNotMatch(code, /finally\s*\{\s*\}|\bcase\d+\s*=/);
    assert.match(code, /\bReady\d+\(/);
});

test("rest text joins accept an empty span and multiple elements", () => {
    run(`import { join } from "common:text";
function lines(...items: Slice<string>): string { return items.join("/"); }
export function main(): void {
    if (lines() !== "" || lines("a", "b") !== "a/b") throw new Error("join");
}`);
});

test("wide constants and System.Int128 signatures retain both halves", () => {
    const cwd = temporaryDirectory("csharp wide ");
    mkdirSync(join(cwd, "src"));
    application(cwd, { restore: false });
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/Wide.cs"),
        `namespace Sample;
public static class Wide {
    public static System.UInt128 Bits(System.Int128 n) => unchecked((System.UInt128)n);
    public static System.Int128 Signed(System.UInt128 n) => unchecked((System.Int128)n);
}`,
    );
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { add as checkedAdd } from "common:checked";
import { Wide } from "./Wide.cs";
import { int128, uint128 } from "lang:numbers";
import { wrappingAdd } from "lang:arithmetic";
import { attr, native } from "lang:attributes";
attr(native({binds: Wide.Bits, thread: "any", requires: "nothing"}), {n: native({escapes: "no"})});
declare function bits(n: int128): uint128;
attr(native({binds: Wide.Signed, thread: "any", requires: "nothing"}), {n: native({escapes: "no"})});
declare function signed(n: uint128): int128;
function classify(x: uint128): int32 {
    switch (x) {
        case 0: return 1;
        case 18446744073709551616: return 2;
        default: return 3;
    }
}
function overflow(n: uint128): boolean {
    try { return checkedAdd(n, 1) !== 0; }
    catch { return true; }
}
export function main(): void {
    const low: int128 = -170141183460469231731687303715884105728;
    const high: uint128 = 340282366920938463463374607431768211455;
    const top = bits(low);
    if (top !== (high >> 1) + 1 || signed(high) !== -1) throw new Error("sign");
    if (top / 18446744073709551616 !== 9223372036854775808 || top % 18446744073709551616 !== 0) throw new Error("divide");
    if (classify(top >> 63) !== 2 || classify(high) !== 3) throw new Error("case");
    if (!overflow(high) || wrappingAdd(bits(-1), 1) !== 0) throw new Error("add");
}`,
    );
    execFileSync("dotnet", ["restore", "Example.csproj", "--disable-parallel", "--disable-build-servers"], {
        cwd,
        timeout: 60000,
    });
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
        cwd,
        timeout: 30000,
    });
});

test("closed packed classes retain logical fields, odd offsets and array strides", () => {
    const cwd = temporaryDirectory("csharp packed ");
    mkdirSync(join(cwd, "src"));
    application(cwd);
    writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
    writeFileSync(
        join(cwd, "src/main.ts"),
        `import { attr, packed as cap, align } from "lang:attributes";
import { Plain } from "lang:capabilities";
import { borrow } from "lang:ownership";

attr(cap(1));
class Header implements Plain {
    tag: uint8;
    length: uint32;
    constructor(tag: uint8, length: uint32) { this.tag = tag; this.length = length; }
}
attr(cap(2));
class Pair implements Plain {
    marker: uint8;
    count: uint32;
    constructor(n: uint32) { this.marker = 5; this.count = n; }
}
attr(cap(1), align(4));
class Aligned implements Plain {
    value: uint32;
    tag: uint8;
    constructor(n: uint32) { this.value = n; this.tag = 2; }
}
function first(h: Aligned): borrow<uint32, h> { return h.value; }
export function main(): void {
    let rows: Header[2] = [new Header(1, 2), new Header(3, 4)];
    rows[1].length = 4294967295;
    if (rows[1].tag !== 3 || rows[1].length !== 4294967295 || rows[0].length !== 2) throw new Error("stride");
    const p = new Pair(27);
    const a = new Aligned(p.count);
    if (p.marker !== 5 || first(a) !== 27 || a.tag !== 2) throw new Error("offset");
}`,
    );
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    const types = moduleSource(cwd);
    assert.match(types, /Size = 5, Pack = 1\)[^}]*FieldOffset\(1\)\]\s+internal uint _length;/);
    assert.match(types, /Size = 6, Pack = 2\)[^}]*FieldOffset\(2\)\]\s+internal uint _count;/);
    assert.match(types, /Size = 8, Pack = 4\)[^}]*FieldOffset\(4\)\]\s+internal byte _tag;/);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--disable-build-servers", ...sdkTargets(cwd)], {
        cwd,
        timeout: 30000,
    });
});
