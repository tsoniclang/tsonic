import assert from "node:assert/strict";
import { before, test } from "node:test";
import { copyFile, mkdir, mkdtemp } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { compileClient } from "@tsonic/host/build";
import { runtimeFiles } from "../../scripts/project.mjs";
import { target } from "../../scripts/target.mjs";

let client, invoke, runtime;
const site = ["machine", { packageInstance: "app", source: "fixture.ts" }, 9, 14];

before(async () => {
    client = await compileClient("test/support/machine.ts", {
        contracts: target.contracts, roots: ["src/emit/operations/call.ts"],
    });
    await mkdir(resolve(".temp"), { recursive: true });
    const directory = await mkdtemp(resolve(".temp/machine-"));
    for (const [name, file] of await runtimeFiles()) await copyFile(file, join(directory, name));
    runtime = name => import(pathToFileURL(join(directory, name)));
    const files = new Map();
    for (let i = 0; i < 41; i++) {
        for (const specialized of [false, true]) {
            const file = client.fileFor(i, specialized, 0);
            if (!files.has(file)) files.set(file, await runtime(file));
        }
    }
    invoke = (index, specialized = false, width = 0) => {
        const name = client.symbolFor(index, specialized, width);
        const file = client.fileFor(index, specialized, width);
        const action = files.get(file)[name];
        assert.equal(typeof action, "function", file + " " + name);
        return action;
    };
});

test("all closed actions select a linked helper and reject malformed calls", () => {
    for (let i = 0; i < 41; i++) {
        assert.equal(client.shape(i), true);
        invoke(i);
        invoke(i, true);
    }
    assert.equal(client.shape(41), false);
    assert.equal(client.delivery(), true);
    const valid = [[0], [0, 1], [0], [0, 1], [0, 1, 4], []];
    for (const [success, failures] of valid.entries()) {
        for (let fail = 0; fail <= 5; fail++) {
            assert.equal(client.pair(success, fail), failures.includes(fail));
        }
    }
});

test("block loans keep the real index, range moves preserve holes, end detaches before failure", () => {
    const [allocate, capacity, put, read, edit, take, end, transfer, slide, free] =
        Array.from({ length: 10 }, (_, i) => invoke(i));
    const kind = client.blockKind(5);
    const a = allocate(6, kind), b = allocate(6, kind);
    assert.ok(a instanceof Int32Array);
    assert.equal(capacity(a), 6);
    for (let i = 0; i < 4; i++) put(a, i, i);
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
    assert.throws(() => end(b, 4, value => {
        released.push(value);
        assert.throws(() => take(b, 4));
        throw Error("cleanup");
    }), /cleanup/);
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

test("interior loans and replacement preserve backing and owner identity", () => {
    const old = {}, next = {};
    const owner = { item: invoke(10)(old) };
    for (const index of [12, 13, 14]) assert.equal(invoke(index)(owner, "item"), owner);
    assert.equal(invoke(40)(owner, "item", next), old);
    assert.equal(invoke(11)(owner.item), next);
});

test("local and across-agent words update once at each width and preserve old values", () => {
    for (let width = 1; width <= 8; width++) {
        const bits = [0, 8, 8, 16, 16, 32, 32, 64, 64][width];
        const signed = width % 2 === 1, wide = bits === 64;
        const native = value => wide ? value : Number(value);
        const high = native((1n << BigInt(bits - Number(signed))) - 1n);
        const low = native(signed ? -(1n << BigInt(bits - 1)) : 0n);
        const one = native(1n);
        for (const shared of [false, true]) {
            const op = i => invoke(i, shared, width);
            const cell = shared ? op(15)(globalThis[client.blockKind(width)], high) : { word: op(15)(high) };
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
    assert.throws(() => invoke(20, true, 9));
});

test("list growth preserves a completed prefix and failure while cutting retires the suffix", () => {
    const list = [];
    invoke(22)(list, 3);
    invoke(23)(list, 0, 2);
    const source = [4, 5];
    invoke(24)(list, source, 0, 2, n => n + 1);
    assert.deepEqual(source, [4, 5]);
    invoke(25)(list, [7], 0, 1, null);
    assert.equal(invoke(26)(list), 7);
    assert.equal(invoke(27)(list, 2, ...site), 5);
    assert.throws(() => invoke(27)(list, 3, ...site), /range/);
    invoke(28)(list, 0, 3, 0, 2, ...site);
    assert.deepEqual(list, [6, 3, 2]);
    invoke(30)(list, 40);
    assert.equal(invoke(21)(list), 3);
    let calls = 0;
    assert.throws(() => invoke(31)(list, 7, 5, x => {
        if (++calls === 3) throw Error("copy");
        return x;
    }, null), /copy/);
    assert.deepEqual(list, [6, 3, 2, 5, 5]);
    const ended = [];
    assert.throws(() => invoke(29)(list, item => {
        assert.equal(list.length, 0);
        ended.push(item);
        throw Error("end " + item);
    }), /end 6/);
    assert.deepEqual(ended, [5, 5, 2, 3, 6]);
    assert.equal(invoke(26)(list), null);
    const bytes = { data: new Uint8Array([1, 2]), count: 2 };
    invoke(30, true)(bytes, 3);
    assert.ok(bytes.data.length >= 5);
    assert.equal(invoke(21, true)(bytes), 2);
});

test("subranges lend the original array, including nested and empty slices", () => {
    const data = [0, 1, 2, 3, 4];
    const first = invoke(32)(data, 0, data.length, 1, 4, ...site);
    const second = invoke(33)(first.data, first.start, first.count, 1, 3, ...site);
    second.data[second.start] = 7;
    assert.deepEqual(data, [0, 1, 7, 3, 4]);
    assert.equal(invoke(32)(data, 1, 3, 3, 3, ...site).count, 0);
    assert.throws(() => invoke(32)(data, 1, 3, 3, 1, ...site), /before/);
    assert.throws(() => invoke(33)(data, 1, 3, 2, 4, ...site), /range/);
});

test("scalar conversions preserve their original fault site", () => {
    assert.equal(invoke(34)(0x1f600), 0x1f600);
    for (const [index, last, bad] of [[35, 127, 128], [36, 65535, 65536], [37, 0x10ffff, 0x110000]]) {
        assert.equal(invoke(index)(last, ...site), last);
        assert.throws(() => invoke(index)(bad, ...site), { category: "ConversionRange", source: "fixture.ts" });
    }
    assert.throws(() => invoke(37)(0xd800, ...site), { category: "ConversionRange" });
});

test("error conversion keeps the original exception, location and one claim", async () => {
    const { installFailure, claimFailure } = await runtime("fault.mjs");
    installFailure((text, place, detail) => ({ text, place, detail, offered: false }), { Other: 0 });
    const Failure = invoke(38);
    const local = new Failure("local", "here");
    assert.equal(local.report.detail, null);
    const external = Object.assign(new Error("native"), { code: 17 });
    const error = invoke(39)(external, "origin");
    assert.equal(error.cause, external);
    assert.equal(invoke(39)(error, "again"), error);
    assert.equal(error.report.place, "origin");
    const held = { error };
    assert.equal(claimFailure(held, "error"), true);
    assert.equal(claimFailure(held, "error"), false);
});
