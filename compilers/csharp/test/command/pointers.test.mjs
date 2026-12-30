import { application, moduleSource } from "../support/project.mjs";
import { inspectOutput } from "../architecture/managed.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { temporaryDirectory } from "../support/temporary.mjs";
import { join, resolve } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import test from "node:test";

function program(source) {
    const cwd = temporaryDirectory("plain storage ");
    // The declarations name the platform package itself, so the project depends on it.
    const dependencies = { "@tsonic/common": "*", "@tsonic/csharp": "*", "@tsonic/platform-csharp": "*" };
    writeFileSync(join(cwd, "package.json"), JSON.stringify({ private: true, dependencies }));
    application(cwd);
    mkdirSync(join(cwd, "src"));
    writeFileSync(join(cwd, "tsonic.json"), '{"main":"src/main.ts","targets":["csharp"]}');
    writeFileSync(join(cwd, "src/main.ts"), source);
    writeFileSync(join(cwd, "src/pointers.ts"), declarations);
    execFileSync(process.execPath, [resolve(process.env.TSONIC_CSHARP_COMMAND), "build"], { cwd, timeout: 60000 });
    moduleSource(cwd);
    return cwd;
}

function compile(cwd, expected, startup) {
    const target = join(cwd, "out/csharp/Tsonic.targets");
    const args = [
        "build",
        "--disable-build-servers",
        "-c",
        "Release",
        "-p:AllowUnsafeBlocks=false",
        "-p:UseSharedCompilation=false",
        "-p:CustomAfterMicrosoftCommonTargets=" + target,
    ];
    if (startup) {
        args.push("-p:StartupObject=" + startup);
    }
    const result = spawnSync("dotnet", args, { cwd, timeout: 60000, encoding: "utf8" });
    assert.equal(result.status, expected, result.stdout + result.stderr);
    return result.stdout + result.stderr;
}

test("unreached pointer operations select no generated raw storage", () => {
    const cwd = program(`import { Plain } from "lang:capabilities";
import { unsafe } from "lang:unsafe";
import { heapAllocate, freeBlock, copyPrefix } from "./pointers";
function dead<T extends Plain>(): void {
    const block = heapAllocate<T>(3);
    unsafe(() => freeBlock<T>(block, 3));
}
function dropped(): void { dead<uint16>(); }
export function main(): void {}`);
    assert.doesNotMatch(readFileSync(join(cwd, "out/csharp/Tsonic.targets"), "utf8"), /generated\/RawStorage\.cs/);
    assert.equal(existsSync(join(cwd, "out/csharp/generated/RawStorage.cs")), false);
});

test("closed pointer operations preserve physical values and isolate the compiler switch", () => {
    const cwd = program(client);
    const name = "generated/RawStorage.cs";
    const file = join(cwd, "out/csharp", name);
    const raw = readFileSync(file, "utf8");
    const changed = raw.replace("*(T*)address", "*((T*)address + 1)");
    assert.notEqual(changed, raw);
    assert.throws(() => inspectOutput(name, changed), /forbidden/);
    assert.throws(() => inspectOutput(name, raw + raw), /forbidden/);
    assert.throws(() => inspectOutput("generated/Other.cs", raw), /forbidden/);
    compile(cwd, 0);
    execFileSync("dotnet", ["bin/Release/net11.0/Example.dll"], { cwd, timeout: 30000 });
    writeFileSync(file, changed);
    assert.match(compile(cwd, 1), /Changed generated storage operations/);
    writeFileSync(file, raw);
    writeFileSync(join(cwd, "Other.cs"), raw.replaceAll("RawStorage", "Other"));
    assert.match(compile(cwd, 1), /CS0227/);
});

const declarations = `import { Plain } from "lang:capabilities";
import { attr, native } from "lang:attributes";
import type { Pointer } from "platform:pointers";
export { heapAllocate, freeBlock, copyPrefix, view as prefix, edit, Pointer } from "platform:pointers";
export { address } from "common:pointers";
attr(native({runtime:"pointer.address", types:[{takes:"any"}], fails:false, reenters:false, thread:"any",
    requires:{text:"Keep the source stationary and live, and respect its bounds and permissions."}}),
    {source:native({escapes:"no"})});
export declare function readAddress<T extends Plain>(source: Slice<T>): Pointer<T>;`;

const client = `import { unsafe } from "lang:unsafe";
import { Pointer, heapAllocate, freeBlock, copyPrefix } from "./pointers";
type Pair = { x: int32; y: uint8 };
type Page = { x: int32; flags: uint8[512] };
function test(): void {
    const p = heapAllocate<uint32>(3);
    const q = heapAllocate<uint32>(3);
    try {
        const tail = unsafe(() => p.offset(2));
        const mid = unsafe(() => tail.offset(-1));
        unsafe(() => p.write(0x12345678));
        unsafe(() => mid.write(42));
        unsafe(() => tail.write(99));
        unsafe(() => copyPrefix<uint32>(q, p, 3));
        const next = unsafe(() => q.offset(1));
        if (unsafe(() => q.read()) !== 0x12345678 || unsafe(() => next.read()) !== 42) throw new Error("copy");
        if (unsafe(() => q.cast<uint8>().read()) !== 0x78) throw new Error("bytes");
    } finally {
        unsafe(() => freeBlock<uint32>(q, 3));
        unsafe(() => freeBlock<uint32>(p, 3));
    }
}
function products(): void {
    const p = heapAllocate<Pair>(2);
    const q = heapAllocate<Page>(2);
    try {
        const pair: Pair = {x: 4, y: 1};
        const second = unsafe(() => p.offset(1));
        unsafe(() => second.write(pair));
        if (unsafe(() => second.read()).x !== 4) throw new Error("pair");
        let values: uint8[512] = [${Array(512).fill(0).join(", ")}];
        values[511] = 97;
        const page: Page = {x: 28, flags: move(values)};
        const item = unsafe(() => q.offset(1));
        unsafe(() => item.write(page));
        const r = unsafe(() => item.read());
        if (r.x !== 28 || r.flags[511] !== 97) throw new Error("page");
    } finally {
        unsafe(() => freeBlock<Pair>(p, 2));
        unsafe(() => freeBlock<Page>(q, 2));
    }
}
export function main(): void {
    const zero = heapAllocate<int32>(0);
    unsafe(() => copyPrefix<int32>(zero, zero, 0));
    unsafe(() => freeBlock<int32>(zero, 0));
    test(); products();
}`;

test("managed slice addresses keep the actual suffix through casts, collection and copy", () => {
    const cwd = program(
        `import { unsafe } from "lang:unsafe";
import { address, readAddress, copyPrefix } from "./pointers";
import { GC } from "System";
function check(source: Slice<uint32>): void {
    const first = unsafe(() => readAddress<uint32>(source.slice(1)));
    const second = unsafe(() => readAddress<uint32>(source.slice(2)));
    const empty = unsafe(() => readAddress<uint32>(source.slice(3)));
    const back = unsafe(() => second.offset(-1));
    const bytes = first.cast<uint8>();
    GC.Collect();
    if (back !== first || second === first) throw new Error("identity");
    if (unsafe(() => first.read()) !== 0x12345678 || unsafe(() => bytes.read()) !== 0x78) throw new Error("read");
    if (unsafe(() => second.offset(1)) !== empty) throw new Error("end");
    if (source[2] !== 3) throw new Error("source");
}
export function main(): void {
    let values: uint32[] = [1, 0x12345678, 3];
    check(values.slice(0));
    let dest: uint32[4] = [5,6,7,8];
    const target = unsafe(() => address<uint32>(dest.slice(1)));
    const src = unsafe(() => readAddress<uint32>(values.slice(1)));
    GC.Collect();
    unsafe(() => copyPrefix<uint32>(target, src, 2));
    const next = unsafe(() => target.offset(1));
    unsafe(() => next.write(42));
    if (dest[0] !== 5 || dest[1] !== values[1] || dest[2] !== 42 || dest[3] !== 8) throw new Error("write");
}`,
    );
    const name = "generated/RawStorage.cs";
    const raw = readFileSync(join(cwd, "out/csharp", name), "utf8");
    assert.match(raw, /Address\(global::System\.Buffers\.MemoryHandle pin\)/);
    inspectOutput(name, raw);
    assert.throws(() => inspectOutput(name, raw.replace("pin.Pointer", "pin.Pointer + 1")), /forbidden/);
    const code = moduleSource(cwd);
    assert.match(code, /using var pin0 = a0\.Pin[^;]+;\s+using var pin1 = a1\.Pin[^;]+;\s+RawStorage\.Copy/);
    compile(cwd, 0);
    execFileSync("dotnet", ["bin/Release/net11.0/Example.dll"], { cwd, timeout: 30000 });
});

test("a managed slice address used only for a cast has no extraction", () => {
    const cwd = program(`import { unsafe } from "lang:unsafe";
import { readAddress } from "./pointers";
export function main(): void {
    let data: uint32[] = [7];
    const place = unsafe(() => readAddress<uint32>(data.slice(0)));
    place.cast<uint8>();
    if (data[0] !== 7) throw new Error("data");
}`);
    assert.equal(existsSync(join(cwd, "out/csharp/generated/RawStorage.cs")), false);
    assert.doesNotMatch(readFileSync(join(cwd, "out/csharp/Tsonic.targets"), "utf8"), /generated\/RawStorage\.cs/);
});

test("a managed pointer range aliases its original slice across a collection", () => {
    const cwd = program(
        `import { address, prefix, edit } from "./pointers";
import { start as schedule } from "common:executor/timer";
import { GC } from "System";
import { unsafe } from "lang:unsafe";
export async function main(): Task<void> {
    let items: uint32[] = [4, 5, 6, 7, 8, 9];
    const base = unsafe(() => address<uint32>(items.slice(1, 5)));
    let next = unsafe(() => base.offset(1));
    {
        let whole: mut<Slice<uint32>> = unsafe(() => edit<uint32>(next, 3));
        let part: mut<Slice<uint32>> = whole.slice(1);
        part[0] = 20;
        GC.Collect();
        part[1] = 22;
        const other = unsafe(() => address<uint32>(part));
        if (unsafe(() => other.read()) !== 20) throw new Error("pin");
    }
    const range = unsafe(() => prefix<uint32>(next, 3));
    await schedule(0, true);
    GC.Collect();
    if (range[0] !== 6 || range[1] + range[2] !== 42 ||
        items[3] !== 20 || items[4] !== 22 || items[5] !== 9) throw new Error("alias");
}`,
    );
    const name = "generated/RawStorage.cs";
    const raw = readFileSync(join(cwd, "out/csharp", name), "utf8");
    inspectOutput(name, raw);
    assert.match(raw, /Call\d+<T>\(nint a0, uint a1\).*@edit<T>\(\(T\*\)a0, a1\)/);
    assert.throws(() => inspectOutput(name, raw.replace("@edit<T>((T*)a0, a1)", "@edit<T>((T*)a0, 0)")), /forbidden/);
    assert.throws(
        () => inspectOutput(name, raw.replace("Slice(first, last - first)", "Slice(0, last - first)")),
        /forbidden/,
    );
    assert.throws(
        () => inspectOutput(name, raw.replace("Slice(rest / sizeof(U), length)", "Slice(0, length)")),
        /forbidden/,
    );
    compile(cwd, 0);
    execFileSync("dotnet", ["bin/Release/net11.0/Example.dll"], { cwd, timeout: 30000 });
    writeFileSync(join(cwd, "LargeWindows.cs"), largeWindows);
    compile(cwd, 0, "LargeWindows");
    execFileSync("dotnet", ["bin/Release/net11.0/Example.dll"], { cwd, timeout: 30000 });
});

// Touch only the ends of a backing store larger than an Int32 byte span.
const largeWindows = `using System;
using Tsonic.Generated;
internal static class LargeWindows {
    private static void Reject(Action read) {
        try { read(); }
        catch (ArgumentOutOfRangeException) { return; }
        throw new Exception("invalid interval accepted");
    }
    public static void Main() {
        var data = GC.AllocateUninitializedArray<long>(268435457);
        data[0] = 71;
        data[^1] = 93;
        var owner = RawStorage.Keep<long>(data.AsMemory());
        nint tail = checked((nint)(1U << 31));
        if (RawStorage.Project<long>(owner, 0, 1)[0] != 71 ||
            RawStorage.Project<long>(owner, tail, 1)[0] != 93 ||
            RawStorage.Managed<long>(owner, tail, 1).Span[0] != 93) { throw new Exception("element offset"); }
        if (RawStorage.Project<int>(owner, 0, 1)[0] != 71 ||
            RawStorage.Project<int>(owner, 0, 536870913)[^1] != 93 ||
            RawStorage.Managed<int>(owner, tail, 1).Span[0] != 93) { throw new Exception("changed type"); }
        if (RawStorage.Project<int>(owner, 4, 536870912)[^1] != 93) { throw new Exception("wide interior"); }
        try {
            _ = RawStorage.Project<byte>(owner, 0, int.MaxValue);
            throw new Exception("unrepresentable covering cast");
        } catch (OverflowException) {}
        var upper = RawStorage.Managed<int>(owner, tail + 4, 1);
        upper.Span[0] = 42;
        GC.Collect();
        if (data[^1] != (42L << 32 | 93L) ||
            RawStorage.Project<int>(owner, tail + 4, 1)[0] != 42) { throw new Exception("interior alias"); }
        if (!RawStorage.Project<int>(owner, 0, 0).IsEmpty ||
            !RawStorage.Managed<int>(owner, tail + 8, 0).IsEmpty) { throw new Exception("empty"); }
        Reject(() => RawStorage.Project<long>(owner, -1, 1));
        Reject(() => RawStorage.Project<int>(owner, tail + 4, 2));
        Reject(() => RawStorage.Managed<int>(owner, tail + 9, 0));
        Reject(() => RawStorage.Managed<long>(owner, nint.MaxValue, 1));
    }
}`;

test("a view of a live heap block keeps its bounds across suspension", () => {
    const cwd = program(`import { start as schedule } from "common:executor/timer";
import { unsafe } from "lang:unsafe";
import { heapAllocate, prefix, freeBlock } from "./pointers";
export async function main(): Task<void> {
    const p = heapAllocate<uint32>(1);
    try {
        unsafe(() => p.write(42));
        const range = unsafe(() => prefix<uint32>(p, 1));
        await schedule(0, true);
        if (range[0] !== 42) { throw new Error("lost view"); }
    } finally {
        unsafe(() => freeBlock<uint32>(p, 1));
    }
}`);
    const name = "generated/RawStorage.cs";
    const raw = readFileSync(join(cwd, "out/csharp", name), "utf8");
    inspectOutput(name, raw);
    assert.match(raw, /class Borrowed<T>/);
    assert.throws(() => inspectOutput(name, raw.replace("index > length", "index >= length")), /forbidden/);
    compile(cwd, 0);
    execFileSync("dotnet", ["bin/Release/net11.0/Example.dll"], { cwd, timeout: 30000 });
});
