import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import test from "node:test";
import { application, providerProject } from "../support/project.mjs";

function client(name, source, extra = []) {
    const root = process.env.TSONIC_LIBRARIES ?? resolve("../../libs");
    const folder = providerProject(
        source,
        [name, ...extra].map(key => [key, join(root, "packages", key)]),
    );
    const options = { cwd: folder, timeout: 60000 };
    execFileSync("dotnet", ["restore", "Example.csproj"], options);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], options);
    execFileSync("dotnet", ["run", "--project", "Example.csproj", "--no-restore"], options);
}

test("unfilled native blocks support zero, fixed extent and partial abandonment", () => {
    client(
        "memory",
        `import { unsafe } from "lang:unsafe";
import { unfilled, unfilledArray } from "@tsonic/memory";
function partial(): void {
    let work = unsafe(() => unfilled<uint8>(4));
    work[0] = 1;
    throw new Error("stop");
}
export function main(): void {
    let bytes = unsafe(() => unfilled<uint8>(0));
    if (bytes.len() !== 0) throw new Error("empty");
    let pair = unsafe(() => unfilledArray<int32, 2>());
    pair[0] = 20;
    pair[1] = 22;
    if (pair[0] + pair[1] !== 42) throw new Error("sum");
    try { partial(); } catch (error) { if (error.message === "stop") return; }
    throw new Error("failure");
}`,
    );
});

test("pointer offsets and allocator growth retain the initialized prefix", () => {
    client(
        "pointers",
        `import { unsafe } from "lang:unsafe";
import { pointer, Heap, AllocatedList, AllocatedBox } from "@tsonic/pointers";
export function main(): void {
    let values: int32[] = [3,4,5];
    const p = unsafe(() => pointer<int32>(values.slice(0)));
    const last = unsafe(() => p.offset(2));
    unsafe(() => last.write(8));
    const middle = unsafe(() => last.offset(-1));
    const n = unsafe(() => middle.read());
    if (values[2] !== 8 || n !== 4) throw new Error("offset");
    const heap = new Heap<int32>();
    let items = unsafe(() => new AllocatedList<int32, Heap<int32>>(heap));
    items.push(3);
    items.push(7);
    items.reserve(17);
    const second = items.slice()[1];
    const lastItem = items.pop();
    if (second !== 7 || lastItem === null || lastItem !== 7) throw new Error("growth");
    let box = unsafe(() => new AllocatedBox<int32, Heap<int32>>(8, heap));
    box.write(17);
    if (box.read() !== 17) throw new Error("box");
}`,
    );
});

test("fixed-width values preserve odd tails, source independence and failed store order", () => {
    client(
        "simd",
        `import { Vector, saturatingAdd } from "@tsonic/simd";
export function main(): void {
    let data: int32[] = [0,1,2,3,4,5,6];
    const a = Vector.load<int32,5>(data.slice(0),1);
    data[1] = 7;
    const b = new Vector<int32,5>(2);
    const c = a.multiplyAdd(b,b);
    if (a.get(0) !== 1 || c.get(4) !== 12 || c.sum() !== 40) throw new Error("tail");
    const top = new Vector<uint8,3>(250);
    const sum = saturatingAdd<uint8,3>(top,top);
    if (sum.get(2) !== 255) throw new Error("saturation");
    try { c.store(data.slice(0),3); }
    catch {
        if (data[3] !== 3 || data[6] !== 6) throw new Error("partial store");
        return;
    }
    throw new Error("range");
}`,
    );
});

test("wide vector copies keep the immutable native payload alive", () => {
    client(
        "simd",
        `import { Vector } from "@tsonic/simd";
export function main(): void {
    let first = new Vector<int32,513>(2);
    const previous = first.clone();
    first = new Vector<int32,513>(5);
    const result = first.multiplyAdd(previous, previous);
    if (result.get(512) !== 12 || previous.get(0) !== 2) throw new Error("wide");
}`,
    );
});

test("a file-declared pointer handle remains a typed address through a copied record", () => {
    client(
        "pointers",
        `import { unsafe } from "lang:unsafe";
import { pointer } from "@tsonic/pointers";
export function main(): void {
    let values: int32[] = [42];
    const p = unsafe(() => pointer<int32>(values.slice(0)));
    const record = { address: p };
    const other = record.clone();
    unsafe(() => other.address.write(8));
    if (unsafe(() => record.address.read()) !== 8) throw new Error("handle");
}`,
    );
});

test("pointer reads and writes of fixed arrays keep independent storage", () => {
    client(
        "pointers",
        `import { unsafe } from "lang:unsafe";
import { pointer } from "@tsonic/pointers";
export function main(): void {
    let rows: (int32[2])[] = [[1,2],[3,4]];
    const p = unsafe(() => pointer<int32[2]>(rows.slice(0)));
    let old = unsafe(() => p.read());
    old[0] = 17;
    if (rows[0][0] !== 1) throw new Error("read alias");
    const next = unsafe(() => p.offset(1));
    unsafe(() => next.write(old));
    if (rows[1][0] !== 17 || rows[1][1] !== 2) throw new Error("store");
}`,
    );
});

test("a partially filled array releases only initialized backing", () => {
    client(
        "memory",
        `import { unsafe } from "lang:unsafe";
import { unfilled } from "@tsonic/memory";
export function main(): void {
    let cells = unsafe(() => unfilled<int32[2]>(3));
    cells[1] = [7, 8];
    cells[1] = [9, 10];
    if (cells[1][1] !== 10) throw new Error("stored pair");
}`,
    );
});

test("growing an allocated list retains wide vector lanes independently", () => {
    client(
        "pointers",
        `import { unsafe } from "lang:unsafe";
import { Heap, AllocatedList } from "@tsonic/pointers";
import { Vector } from "@tsonic/simd";
type Row = Vector<int32, 513>;
export function main(): void {
    const heap = new Heap<Row>();
    let rows = unsafe(() => new AllocatedList<Row, Heap<Row>>(heap));
    rows.push(new Vector<int32, 513>(7));
    rows.reserve(3);
    rows.push(new Vector<int32, 513>(8));
    if (rows.slice()[0].get(512) !== 7 || rows.slice()[1].get(0) !== 8) throw new Error("lanes");
}`,
        ["simd"],
    );
});

test("signed and unsigned saturation across full blocks and tails", () => {
    client(
        "simd",
        `import { Vector, saturatingAdd } from "@tsonic/simd";
export function main(): void {
    const bottom = new Vector<int8, 17>(-110);
    const x = saturatingAdd<int8, 17>(bottom, bottom);
    if (x.get(0) !== -128 || x.get(16) !== -128) throw new Error("low");
    const top = new Vector<uint16, 19>(60000);
    const y = saturatingAdd<uint16, 19>(top, top);
    if (y.get(15) !== 65535 || y.get(18) !== 65535) throw new Error("high");
}`,
    );
});

for (const [type, init] of [
    ["string", 'name + "!"'],
    ["int32[]", "[1,2,3]"],
    ["Box", "new Box(name)"],
]) {
    test("failed construction frees native field " + type, () => {
        const cwd = temporaryDirectory("csharp partial ");
        application(cwd);
        mkdirSync(join(cwd, "src"));
        writeFileSync(join(cwd, "tsonic.json"), JSON.stringify({ main: "src/main.ts", targets: ["csharp"] }));
        writeFileSync(
            join(cwd, "src/main.ts"),
            `import { reference } from "lang:classes";
@reference class Box {
    name: string;
    constructor(name: string) { this.name = name + "!"; }
}
class Pair {
    first: ${type};
    second: int32;
    constructor(name: string, divisor: int32) { this.first = ${init}; this.second = 10 / divisor; }
}
export function main(): void {
    try { const pair = new Pair("value", 0); }
    catch (error) { return; }
    throw new Error("missing error");
}`,
        );
        execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 30000 });
        const file = join(cwd, "out/csharp/runtime/storage/Allocation.cs");
        const source = readFileSync(file, "utf8")
            .replace(/class Allocation\s*\{/, "$&\n    internal static long Live;")
            .replaceAll("            return ", "            Live++; return ")
            .replace(
                /=> NativeMemory\.(AlignedFree|Free)\(data\);/g,
                "{ if (data != null) Live--; NativeMemory.$1(data); }",
            );
        assert.equal(source.match(/Live\+\+/g)?.length, 2);
        assert.equal(source.match(/Live--/g)?.length, 2);
        writeFileSync(file, source);
        writeFileSync(
            join(cwd, "Probe.cs"),
            `namespace Tsonic.Generated;
static class Probe {
    public static void Main() {
        Start.Main(); // initialize process-lifetime constants
        var before = Live();
        for (int i = 0; i < 10; i++) Start.Main();
        var delta = Live() - before;
        if (delta != 0) throw new System.Exception("live delta " + delta);
    }
    // Each thrown Fault owns a native message until the CLR finalizes it.
    // Unreachable failed instances have no finalizer to free their fields.
    static long Live() {
        System.GC.Collect();
        System.GC.WaitForPendingFinalizers();
        return Allocation.Live;
    }
}`,
        );
        execFileSync("dotnet", ["run", "--project", "Example.csproj", "-p:StartupObject=Tsonic.Generated.Probe"], {
            cwd,
            timeout: 45000,
        });
    });
}

test("SIMD uses inline data at 4096 bytes and a shared wide block above it", () => {
    client(
        "simd",
        `import { Vector } from "@tsonic/simd";
export function main(): void {
    const edge = new Vector<int32,1024>(3);
    const exact = edge.multiplyAdd(edge, edge);
    let next = new Vector<int32,1025>(2);
    const saved = next.clone();
    next = new Vector<int32,1025>(7);
    const wide = next.multiplyAdd(saved, saved);
    if (exact.get(1023) !== 12 || wide.get(1024) !== 16 || saved.get(0) !== 2) throw new Error("width");
}`,
    );
});

test("one application links the generated V2 and V4 carriers of memory and simd", () => {
    client(
        "memory",
        `import { unsafe } from "lang:unsafe";
import { unfilledArray } from "@tsonic/memory";
import { Vector } from "@tsonic/simd";
export function main(): void {
    let pair = unsafe(() => unfilledArray<int32, 2>());
    pair[0] = 2;
    pair[1] = 3;
    const a = new Vector<int32, 4>(pair[0]);
    const b = new Vector<int32, 4>(pair[1]);
    if (a.dot(b) !== 24) throw new Error("dot");
}`,
        ["simd"],
    );
});
