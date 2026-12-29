import assert from "node:assert/strict";
import { before, test } from "node:test";
import { copyFile, mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { compileClient } from "@tsonic/host/build";
import { emitted, prepared, runtimeFiles, write } from "../../build/project.mjs";
import { target } from "../../build/target.mjs";

const { limits } = await import(new URL("../test/cases/read.mjs", import.meta.resolve("@tsonic/host/build")));
const { addFrame } = await import(
    new URL("../test/program/entry/executor.mjs", import.meta.resolve("@tsonic/host/build"))
);
let client, invoke, runtime, directory;
const site = ["machine", { packageInstance: "app", source: "fixture.ts" }, 9, 14];

before(async () => {
    client = await compileClient("test/support/machine.ts", {
        contracts: target.contracts,
        roots: ["src/index.ts"],
        hostRoots: ["src/index.ts"],
    });
    await mkdir(resolve(".temp"), { recursive: true });
    directory = await mkdtemp(resolve(".temp/machine-"));
    for (const [name, file] of await runtimeFiles()) {
        await copyFile(file, join(directory, name));
    }
    runtime = name => import(pathToFileURL(join(directory, name)));
    const files = new Map();
    for (const [file] of await runtimeFiles()) {
        files.set(file, await runtime(file));
    }
    invoke = (index, specialized = false, width = 0) => {
        const name = client.symbolFor(index, specialized, width);
        const file = client.fileFor(index, specialized, width);
        const action = files.get(file)[name];
        assert.equal(typeof action, "function", file + " " + name);
        return action;
    };
});

test("all closed actions have valid shapes and every requested helper links", () => {
    for (let i = 0; i < 41; i++) {
        assert.equal(client.shape(i), true);
    }
    assert.equal(client.shape(41), false);
    for (const i of [
        0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 16, 17, 18, 19, 20, 22, 23, 24, 25, 26, 29, 30, 31, 35, 36, 37, 38,
    ]) {
        invoke(i);
        invoke(i, true);
    }
    invoke(15, true);
    assert.equal(client.delivery(), true);
    const valid = [...Array(5).fill([0, 1, 4]), []];
    for (const [success, failures] of valid.entries()) {
        for (let fail = 0; fail <= 5; fail++) {
            assert.equal(client.pair(success, fail), failures.includes(fail));
        }
    }
});

test("block loans keep the real index, range moves preserve holes, end detaches before failure", () => {
    const [allocate, capacity, put, read, edit, take, end, transfer, slide, free] = Array.from({ length: 10 }, (_, i) =>
        invoke(i),
    );
    const kind = client.blockKind(5);
    const a = allocate(6, kind),
        b = allocate(6, kind);
    assert.ok(a instanceof Int32Array);
    assert.equal(capacity(a), 6);
    for (let i = 0; i < 4; i++) {
        put(a, i, i);
    }
    assert.equal(read(a, 0), a);
    edit(a, 1)[1] = 9;
    assert.throws(() => put(a, 0, 0));
    slide(a, 1, 0, 4);
    assert.throws(() => read(a, 0));
    slide(a, 0, 1, 4);
    assert.throws(() => edit(a, 4));
    assert.throws(() => transfer(b, 0, a, 1, 4));
    assert.throws(() => read(b, 0));
    transfer(b, 1, a, 0, 4);
    assert.deepEqual([...b], [0, 0, 9, 2, 3, 0]);
    free(a);
    assert.throws(() => capacity(a));
    assert.throws(() => free(b));
    assert.equal(take(b, 2), 9);
    const released = [];
    assert.throws(
        () =>
            end(b, 4, value => {
                released.push(value);
                assert.throws(() => take(b, 4));
                throw Error("cleanup");
            }),
        /cleanup/,
    );
    assert.deepEqual(released, [3]);
    end(b, 1, null);
    end(b, 3, null);
    free(b);
    const slots = allocate(3, "Array");
    put(slots, 0, null);
    put(slots, 1, undefined);
    const owner = {};
    put(slots, 2, owner);
    slide(slots, 2, 2, 1);
    slide(slots, 3, 3, 0);
    assert.equal(take(slots, 2), owner);
    assert.equal(slots[2], undefined);
    assert.equal(take(slots, 1), undefined);
    assert.equal(take(slots, 0), null);
    free(slots);
});

test("local and across-agent words update once at each width and preserve old values", () => {
    for (let width = 1; width <= 8; width++) {
        const bits = [0, 8, 8, 16, 16, 32, 32, 64, 64][width];
        const signed = width % 2 === 1,
            wide = bits === 64;
        const native = value => (wide ? value : Number(value));
        const high = native((1n << BigInt(bits - Number(signed))) - 1n);
        const low = native(signed ? -(1n << BigInt(bits - 1)) : 0n);
        const one = native(1n);
        for (const shared of [false, true]) {
            const op = i => invoke(i, shared, width);
            const cell = shared ? op(15)(globalThis[client.blockKind(width)], high) : { word: high };
            const args = shared ? [cell] : [cell, "word"];
            assert.equal(op(20)(...args, one), high);
            assert.equal(op(16)(...args), low);
            assert.equal(op(19)(...args, high, one), low);
            assert.equal(op(19)(...args, low, one), low);
            assert.equal(op(18)(...args, high), one);
            op(17)(...args, low);
            assert.equal(op(16)(...args), low);
        }
    }
    const bit = invoke(15, true, 9)(Uint8Array, true);
    assert.equal(invoke(18, true, 9)(bit, false), true);
    assert.equal(invoke(19, true, 9)(bit, false, true), false);
    assert.equal(invoke(16, true, 9)(bit), true);
    // The shared validator rejects FetchAdd on boolean in client.delivery().
});

test("list growth preserves a completed prefix and failure while cutting retires the suffix", async () => {
    const list = [];
    invoke(22)(list, 3);
    invoke(23)(list, 0, 2);
    const source = [4, 5];
    invoke(24)(list, source, 0, 2, n => n + 1);
    assert.deepEqual(source, [4, 5]);
    invoke(25)(list, [7], 0, 1, null);
    assert.equal(invoke(26)(list), 7);
    assert.deepEqual(list, [2, 3, 5, 6]);
    list.splice(2, 1);
    const { exchange } = await runtime("slice.mjs");
    exchange(list, 0, 3, 0, 2, ...site);
    assert.deepEqual(list, [6, 3, 2]);
    invoke(30)(list, 40);
    assert.equal(list.length, 3);
    let calls = 0;
    assert.throws(
        () =>
            invoke(31)(
                list,
                7,
                5,
                x => {
                    if (++calls === 3) {
                        throw Error("copy");
                    }
                    return x;
                },
                null,
            ),
        /copy/,
    );
    assert.deepEqual(list, [6, 3, 2, 5, 5]);
    const ended = [];
    assert.throws(
        () =>
            invoke(29)(list, item => {
                assert.equal(list.length, 0);
                ended.push(item);
                throw Error("end " + item);
            }),
        /end 6/,
    );
    assert.deepEqual(ended, [5, 5, 2, 3, 6]);
    assert.equal(invoke(26)(list), null);
    const bytes = { data: new Uint8Array([1, 2]), count: 2 };
    invoke(30, true)(bytes, 3);
    assert.ok(bytes.data.length >= 5);
    assert.equal(bytes.count, 2);
});

test("nested and empty slices retain the original storage and check both bounds", async () => {
    await runApplication(
        `
        function update(xs: mut<int32[]>): void {
            let first: mut<Slice<int32>> = xs.slice(1, 4);
            let second: mut<Slice<int32>> = first.slice(1, 3);
            second[0] = 7;
        }
        function range(xs: int32[], a: uint32, b: uint32): uint32 { return xs.slice(1, 4).slice(a, b).len(); }
        export function main(): void {
            let xs: int32[] = [0, 1, 2, 3, 4];
            update(xs);
            if (xs[2] !== 7 || range(xs, 3, 3) !== 0) throw new Error("slice");
            let failures = 0;
            try { range(xs, 3, 1); } catch (e) { failures += 1; }
            try { range(xs, 2, 4); } catch (e) { failures += 1; }
            if (failures !== 2) throw new Error("bounds");
        }`,
        "subranges",
    );
});

test("scalar conversions preserve their original fault site", () => {
    for (const [index, last, bad] of [
        [35, 127, 128],
        [36, 65535, 65536],
        [37, 0x10ffff, 0x110000],
    ]) {
        assert.equal(invoke(index)(last, ...site), last);
        assert.throws(() => invoke(index)(bad, ...site), { category: "ConversionRange", source: "fixture.ts" });
    }
    assert.throws(() => invoke(37)(0xd800, ...site), { category: "ConversionRange" });
});

test("error conversion keeps the original exception, location and one claim", async () => {
    const { claimFailure } = await runtime("fault.mjs");
    const { errorFrom } = await runtime("library.mjs");
    const Failure = invoke(38);
    const local = new Failure("local", "here");
    assert.equal(local.code, null);
    const external = Object.assign(new Error("native"), { code: 17 });
    const error = errorFrom(external, "origin");
    assert.equal(error.cause, external);
    assert.equal(error.code, 17);
    assert.equal(errorFrom(error, "again"), error);
    assert.equal(error.place, "origin");
    const held = { error };
    assert.equal(claimFailure(held, "error"), true);
    assert.equal(claimFailure(held, "error"), false);
});

function checked(text, launch = null) {
    const project = client.createProject(true);
    client.limitSource(project, limits.modules, limits.bytes, limits.nodes, limits.diagnostics);
    client.limitAnalysis(project, limits.depth, limits.work, limits.instances);
    client.limitEvaluation(project, limits.evaluationSteps, limits.evaluationFrames, limits.evaluationBytes);
    client.addModule(project, "app", "main.ts", Buffer.from(text));
    client.nameModule(project, "main.ts", "main.ts", "main.ts");
    client.addRoot(project, "app", "main.ts");
    if (launch !== null) {
        client.addModule(project, "driver", "entry.ts", Buffer.from(launch));
        client.addDriver(project, "launch", "driver", "entry.ts", "pump");
        addFrame(client, project);
    }
    const result = client.checkSource(project);
    if (result.assembly === null) {
        throw Error(JSON.stringify(result.issue ?? result.limit ?? result.diagnostics));
    }
    return result.assembly;
}

async function runApplication(text, name) {
    const request = prepared(client, checked(text), client.createChoices());
    const project = emitted(client, request, client.createOptions(false));
    const path = join(directory, name);
    await write(path, project);
    await import(pathToFileURL(join(path, "start.mjs")));
}

test("the selected driver enters once instead of main", async () => {
    const assembly = checked(
        'export async function main(): Task<void> { throw new Error("main"); }',
        `import { once } from "lang:ownership";
        export function pump(job: owned<once<() => void>>): void {}
        export function pump(job: owned<once<() => Task<void>>>): void {}`,
    );
    const request = prepared(client, assembly, client.createChoices());
    const project = emitted(client, request, client.createOptions(false));
    const start = project.files.find(file => file.path === "start.mjs").text;
    const calls = [...start.matchAll(/^([\w$]+)\(\);$/gm)];
    assert.equal(calls.length, 1);
    assert.ok(start.includes("const { " + calls[0][1] + " } = await import("));
    const path = join(directory, "driver");
    await write(path, project);
    await import(pathToFileURL(join(path, "start.mjs")));
});

test("scalar conversions and error delivery keep their failure routes", async () => {
    await runApplication(
        `
        function point(n: uint32): uint32 { return char(n).code; }
        function ascii(c: char): uint8 { return c.code8; }
        function unit(c: char): uint16 { return c.code16; }
        function fail(message: string): void { throw new Error(message); }
        export function main(): void {
            if (point(1114111) !== 1114111 || point(57344) !== 57344 || point(55295) !== 55295) throw new Error("point");
            if (ascii(char(127)) !== 127 || unit(char(65535)) !== 65535) throw new Error("narrow");
            let count: int32 = 0;
            try { point(55296); } catch (e) { count += 1; }
            try { point(57343); } catch (e) { count += 1; }
            try { point(1114112); } catch (e) { count += 1; }
            try { ascii(char(128)); } catch (e) { count += 1; }
            try { unit(char(65536)); } catch (e) { count += 1; }
            try { fail("kept"); } catch (e) { if (e.message === "kept") count += 1; }
            if (count !== 6) throw new Error("wrong catch");
        }`,
        "scalars",
    );
});

test("list calls keep both spread modes and leave the list intact on a failed swap", async () => {
    await runApplication(
        `
        import { move } from "lang:ownership";
        function initial(): int32[] {
            let first: int32[] = [1, 2];
            return [...move(first), 3];
        }
        function longer(xs: int32[]): int32[] { return [...xs, 4]; }
        export function main(): void {
            const source = initial();
            let xs = longer(source);
            xs.reserve(3);
            xs.push(5);
            xs.insert(4, 9);
            xs.swap(0, 5);
            let failed = false;
            try { xs.swap(1, xs.len()); } catch (e) { failed = true; }
            if (!failed || source.len() !== 3 || xs.len() !== 6 || xs[0] !== 5 || xs[1] !== 2) throw new Error("swap");
            const last = xs.pop();
            if (last === null || last !== 1 || xs.remove(4) !== 9) throw new Error("remove");
            let outside = false;
            try { xs.remove(xs.len()); } catch (error) { outside = true; }
            if (!outside || xs.len() !== 4) throw new Error("remove bounds");
            xs.resize(6, 7);
            if (xs[5] !== 7 || xs[3] !== 4) throw new Error("grow");
            xs.resize(2, 8);
            if (xs.len() !== 2 || xs[1] !== 2) throw new Error("shrink");
            xs.clear();
            if (xs.len() !== 0 || xs.pop() !== null) throw new Error("empty");
        }`,
        "list-actions",
    );
});

test("a writable part and both split results change the same storage", async () => {
    await runApplication(
        `
        import { mut } from "lang:ownership";
        import { Slice } from "lang:collections";
        function edit(xs: mut<int32[]>): void {
            let view: mut<Slice<int32>> = xs.slice(1);
            view.swap(0, 1);
        }
        function halves(xs: mut<int32[]>): void {
            let [left, right]: mut<Slice<int32>> = xs.split(2);
            left[0] = right[0];
            right[1] = left[1];
        }
        export function main(): void {
            let xs: int32[] = [1, 2, 3, 4];
            edit(xs);
            halves(xs);
            const fixed: int32[3] = [1, 2, 3];
            if (fixed.len() !== 3 || xs.slice(1, 3).len() !== 2) throw new Error("length");
            if (xs[0] !== 2 || xs[1] !== 3 || xs[2] !== 2 || xs[3] !== 3) throw new Error("split");
        }`,
        "slice-actions",
    );
});

test("whole-place replacement returns the old value and installs the new one", async () => {
    await runApplication(
        `
        import { replace } from "lang:storage";
        import { mut } from "lang:ownership";
        class Item { value: int32; constructor() { this.value = 11; } }
        function take(place: mut<int32>): int32 { return replace(place, 13); }
        export function main(): void {
            let item = new Item();
            if (take(item.value) !== 11 || item.value !== 13) throw new Error("field");
            let cell: int32 = 17;
            if (take(cell) !== 17 || cell !== 13) throw new Error("cell");
            let xs: int32[] = [3, 5];
            const old = replace(xs[1], 7);
            if (old !== 5 || xs[0] !== 3 || xs[1] !== 7) throw new Error("element");
            const prior = replace(xs, [9]);
            if (prior.len() !== 2 || prior[1] !== 7 || xs.len() !== 1 || xs[0] !== 9) throw new Error("list");
        }`,
        "replace-value",
    );
});

test("clear detaches the list and the last failure in reverse order wins", async () => {
    const { clearItems } = await runtime("array.mjs");
    const items = ["first", "second"];
    const seen = [];
    function release(item) {
        assert.equal(items.length, 0);
        seen.push(item);
        throw new Error(item);
    }
    assert.throws(() => clearItems(items, release), { message: "first" });
    clearItems(items, release);
    assert.deepEqual(seen, ["second", "first"]);
});

test("ordinary declarations own their fields even with library names", async () => {
    await runApplication(
        `
        class Map {
            count: int32;
            constructor(n: int32) { this.count = n; }
        }
        class Set {
            key: Map;
            constructor() { this.key = new Map(7); }
        }
        export function main(): void {
            let set = new Set();
            set.key.count += 2;
            if (set.key.count !== 9) throw new Error("field");
        }`,
        "tables",
    );
});
