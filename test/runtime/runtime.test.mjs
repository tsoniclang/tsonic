import assert from "node:assert/strict";
import { once } from "node:events";
import { readFile, readdir } from "node:fs/promises";
import test from "node:test";
import { Worker } from "node:worker_threads";
import * as threadsProvider from "@tsonic/javascript/threads";
import { createAtomic } from "../../dist/runtime/atomic.mjs";
import { errorFrom } from "../../dist/runtime/library.mjs";
import * as fault from "../../dist/runtime/fault.mjs";
import { spreadMap } from "../../dist/runtime/map.mjs";
import { createMutex, lock, unlock } from "../../dist/runtime/mutex.mjs";
import { createMutexAcross, lockAcross, unlockAcross } from "../../dist/runtime/mutex-worker.mjs";
import { unwind } from "../../dist/runtime/release.mjs";
import { packBFloat, expandBFloat, roundBFloat, round32 } from "../../dist/runtime/round.mjs";
import { leaveAcross, keepLocal, shareAcross, upgradeAcross } from "../../dist/runtime/shared-worker.mjs";
import { leave, retain, share, upgrade } from "../../dist/runtime/shared.mjs";
import { random } from "../output/generate.mjs";
import { failureTexts } from "../support/failure-texts.mjs";

const folder = new URL("../../dist/runtime/", import.meta.url);
const store = (view, offset, value) => view.setFloat64(offset, value, true);
async function threads(...jobs) {
    return Promise.all(jobs.map(async workerData => {
        const worker = new Worker(new URL("./thread.mjs", import.meta.url), { workerData });
        // Both are awaited from the start: the thread can end right after its answer.
        const [[answer]] = await Promise.all([once(worker, "message"), once(worker, "exit")]);
        return answer;
    }));
}

test("the catalog and public provider list every runtime function and import", async () => {
    const catalog = await readFile(new URL("../../src/runtime/catalog.ts", import.meta.url), "utf8");
    const emitter = new URL("../../src/emit/", import.meta.url);
    const requested = new Set();
    for (const file of await readdir(emitter, { recursive: true })) {
        if (!file.endsWith(".ts")) continue;
        const source = await readFile(new URL(file, emitter), "utf8");
        for (const [, names] of source.matchAll(/import \{([^}]+)\} from "[^"]*\/runtime\/catalog\.js";/g)) {
            for (const name of names.match(/\bruntime\w+/g) ?? []) requested.add(name);
        }
    }
    const bindings = [...catalog.matchAll(/export const (\w+) = new RuntimeFunction\(/g)].map(match => match[1]);
    assert.deepEqual([...requested].sort(), bindings.sort());
    const files = new Map(Array.from(catalog.matchAll(/const (\w+) = new RuntimeFile\("([^"]+)", (?:(\w+)\.name|null), (?:(\w+)\.name|null)\)/g),
        ([, constant, name, ...needs]) => [constant, { name, needs: needs.filter(Boolean), functions: [] }]));
    for (const [, constant, name] of catalog.matchAll(/new RuntimeFunction\((\w+), "(\w+)"\)/g)) files.get(constant).functions.push(name);
    files.set("threadsProvider", { name: "threads.mjs", needs: [], functions: ["condition", "scope"] });
    assert.deepEqual([...files.values()].map(file => file.name).sort(), (await readdir(folder)).filter(name => name.endsWith(".mjs")).sort());
    for (const { name, needs, functions } of files.values()) {
        const text = await readFile(new URL(name, folder), "utf8");
        const imports = Array.from(text.matchAll(/from "\.\/([^"]+)"/g), match => match[1]);
        // A file can also import what the one that it needs imports itself.
        const near = needs.map(row => files.get(row)), known = near.concat(near.flatMap(file => file.needs.map(row => files.get(row))));
        assert.ok(near.every(file => imports.includes(file.name)) && imports.every(row => known.some(file => file.name === row)), name);
        const internal = { "library.mjs": ["closeInputs", "closeWait"], "fault.mjs": ["group", "missing", "order", "reentry", "separator"], "reader.mjs": ["readMistake", "readPattern"] }[name] ?? [];
        assert.deepEqual([...functions, ...internal].sort(), Object.keys(await import(new URL(name, folder))).sort(), name);
    }
});

test("native bindings can enter a fresh scope but cannot release a guard", () => {
    assert.deepEqual(Object.keys(threadsProvider), ["condition", "scope"]);
    const seen = [], failure = new Error("scope body");
    assert.throws(() => threadsProvider.scope(outer => {
        seen.push(outer);
        try {
            threadsProvider.scope(inner => { seen.push(inner); throw failure; });
        } finally {
            seen.push("cleanup");
        }
    }), error => error === failure);
    assert.equal(seen.length, 3);
    assert.notEqual(seen[0], seen[1]);
    assert.equal(seen[2], "cleanup");
});

test("notifications on independent conditions leave the held mutex and its payload untouched", () => {
    const mutex = createMutex(42);
    const first = threadsProvider.condition(mutex), second = threadsProvider.condition(mutex);
    assert.notEqual(first, second);
    const guard = lock(mutex);
    first.signal();
    second.signalAll();
    assert.equal(guard.value, 42);
    assert.equal(mutex.held, true);
    unlock(guard);
    first.signalAll();
    second.signal();
    assert.equal(mutex.held, false);
});

test("a fault carries its category, operation and place, and the text of the language", async () => {
    const site = { packageInstance: "project", source: "main.ts" };
    const texts = {};
    for (const [name, fail] of Object.entries(fault)) {
        if (["uncopied", "Failure", "installFailure", "failureDetail", "claimFailure"].includes(name)) continue;
        assert.throws(() => fail("Operation", site, 4, 9), error => {
            assert.ok(error instanceof fault.Failure && error instanceof Error, name);
            assert.deepEqual({ ...error }, { category: error.category, operation: "Operation", packageInstance: "project", source: "main.ts", start: 4, end: 9 });
            assert.equal(errorFrom(error), error);
            texts[error.category] = error.message;
            return true;
        });
    }
    assert.deepEqual(texts, await failureTexts());
});

test("pending work is released from the top, also after an error, and the last error arrives", () => {
    const seen = [], step = ({ id, inside = [], bad = false }, work) => {
        seen.push(id);
        for (const one of inside) work.push(step, one);
        if (bad) throw new Error("" + id);
    };
    const value = { id: 1, inside: [{ id: 5, bad: true }, { id: 2, bad: true, inside: [{ id: 4 }, { id: 3 }] }] };
    assert.throws(() => unwind(step, value), { message: "5" });
    assert.deepEqual(seen.splice(0), [1, 2, 3, 4, 5]);
    const map = new Map([[1, { value: { id: 1 } }], [2, { value: { id: 2 } }]]);
    unwind((given, work) => spreadMap(given, step, work), map);
    assert.deepEqual([map.size, seen], [0, [2, 1]]);
});

test("a 64-bit integer is rounded once to float32, ties to even", () => {
    // The nearest of the two neighbours in float32, compared exactly as integers.
    const nearest = value => {
        const view = new DataView(new ArrayBuffer(4));
        view.setFloat32(0, Math.fround(Number(value)));
        const middle = view.getInt32(0);
        let best = null;
        for (const pattern of [middle - 1, middle, middle + 1]) {
            view.setInt32(0, pattern);
            const candidate = view.getFloat32(0);
            if (!Number.isInteger(candidate)) continue;
            const difference = BigInt(candidate) - value;
            const distance = difference < 0n ? -difference : difference;
            if (best === null || distance < best.distance || (distance === best.distance && pattern % 2 === 0)) best = { candidate, distance };
        }
        return best.candidate;
    };
    const values = [0n, 1n, -1n, 16777215n, 16777216n, 16777217n, 16777219n, -16777217n, 2n ** 63n - 1n, -(2n ** 63n), 2n ** 64n - 1n,
        // Rounding to 53 bits first gives the wrong neighbour here.
        2n ** 60n + 2n ** 36n + 1n, 2n ** 60n + 2n ** 36n, 2n ** 60n + 3n * 2n ** 36n - 1n];
    const r = random(3);
    for (let index = 0; index < 20000; index += 1) values.push(BigInt.asIntN(64, BigInt(r.next()) << 32n | BigInt(r.next())) >> BigInt(r.below(40)));
    for (const value of values) assert.equal(round32(value), value === 0n ? 0 : nearest(value), String(value));
    assert.notEqual(round32(2n ** 60n + 2n ** 36n + 1n), Math.fround(Number(2n ** 60n + 2n ** 36n + 1n)));
});

test("a hundred thousand awaits one after the other need no deep stack", async () => {
    let count = 0;
    while (count < 100000) count = await Promise.resolve(count + 1);
    assert.equal(count, 100000);
});

test("an atomic holds its value in shared memory", () => {
    for (const [Kind, value] of [[Int32Array, -5], [Uint32Array, 4294967295], [BigInt64Array, -(2n ** 63n)], [Uint8Array, 1]]) {
        const cell = createAtomic(Kind, value);
        assert.equal(Atomics.load(cell, 0), value);
        assert.equal(cell.length, 1);
        assert.ok(cell.buffer instanceof SharedArrayBuffer);
    }
    assert.equal(Atomics.load(createAtomic(Uint8Array, true), 0), 1);
});

test("a lock excludes the other threads", async () => {
    const mutex = createMutexAcross(8, store, 0);
    const job = { job: "count", mutex, rounds: 20000 };
    await threads(job, job, job);
    assert.equal(mutex.data.getFloat64(0, true), 60000);
    assert.equal(Atomics.load(mutex.owner, 0), 0);
    unlockAcross(lockAcross(mutex, view => view.getFloat64(0, true), "Lock", null, 0, 0), store);
    assert.equal(mutex.data.getFloat64(0, true), 60000);
});

test("a second lock in one thread fails, and a failed load frees the lock", async () => {
    const [{ twice, broken, owner }] = await threads({ job: "reenter", mutex: createMutexAcross(8, store, 1) });
    assert.deepEqual(twice, { message: "The lock is already held", category: "LockReentry", operation: "Lock", packageInstance: "project",
        source: "main.ts", start: 3, end: 9 });
    assert.equal(broken.message, "Broken load");
    assert.equal(owner, 0);
});

test("a mutex of one thread gives its own value, and a second lock fails until the first one ends", () => {
    const mutex = createMutex([1]), guard = lock(mutex, "Lock", null, 0, 0);
    guard.value.push(2);
    assert.throws(() => lock(mutex, "Lock", { packageInstance: "project", source: "main.ts" }, 3, 9), { category: "LockReentry", start: 3 });
    unlock(guard);
    assert.deepEqual(lock(mutex, "Lock", null, 0, 0).value, [1, 2]);
    assert.throws(() => structuredClone(keepLocal(createMutex([1]))), { name: "DataCloneError" });
});

test("the last owner is the only one that is told so", () => {
    const handle = share("value");
    assert.equal(retain(handle), handle);
    assert.equal(upgrade(handle), handle);
    assert.deepEqual([leave(handle), leave(handle), leave(handle)], [false, false, true]);
    assert.equal(upgrade(handle), null);
    assert.equal(handle.owners, 0);
});

test("owners in several threads end exactly once", async () => {
    const handle = shareAcross(1);
    Atomics.store(handle.owners, 0, 4n);
    const job = { job: "owners", handle, rounds: 20000 };
    const answers = await threads(job, job, job);
    for (const { last, refused, final } of answers) assert.deepEqual([last, refused, final], [0, 0, false]);
    assert.equal(Atomics.load(handle.owners, 0), 1n);
    assert.equal(leaveAcross(handle), true);
    assert.equal(upgradeAcross(handle), null);
});

test("a handle that belongs to one thread cannot be posted", () => {
    const { port1, port2 } = new MessageChannel();
    assert.throws(() => port1.postMessage(keepLocal(share({}))), { name: "DataCloneError" });
    port1.close();
    port2.close();
});

test("bfloat16 uses the original integer or binary64 bits, including a low bit past a midpoint", () => {
    assert.equal(roundBFloat(2n ** 63n + 2n ** 55n + 1n), 2 ** 63 + 2 ** 56);
    assert.equal(roundBFloat(-(2n ** 63n + 2n ** 55n)), -(2 ** 63));
    assert.equal(roundBFloat(1.0039062500000002), 1.0078125);
    assert.equal(roundBFloat(1.00390625), 1);
    assert.equal(roundBFloat(-(2 ** -134)), -0);
    assert.equal(roundBFloat(2 ** -134 + 2 ** -186), 2 ** -133);
    assert.equal(roundBFloat(2 ** 128 - 2 ** 119), Infinity);
    assert.equal(roundBFloat(NaN), NaN);
    for (const word of [0, 1, 0x7f7f, 0x7f80, 0x8000, 0x80a1, 0xff80]) assert.equal(packBFloat(expandBFloat(word)), word);
});

test("clear and shrink detach the entire suffix before the first end, including on failure", async () => {
    const { cutList, resizeList } = await import("../../dist/runtime/array.mjs");
    for (const count of [0, 1]) {
        const list = [1, 2, 3, 4], trace = [];
        function end(item) {
            trace.push([item, ...list]);
            if (item !== 3) throw new Error("end " + item);
        }
        assert.throws(() => {
            if (count) resizeList(list, count, null, null, end);
            else cutList(list, 0, end);
        }, { message: count ? "end 2" : "end 1" });
        assert.deepEqual(trace, count ? [[4, 1], [3, 1], [2, 1]] : [[4], [3], [2], [1]]);
        assert.deepEqual(list, count ? [1] : []);
    }
});

test("recursive map ends retain the remaining entries through failing descendants", () => {
    const map = new Map([[1, { value: 1 }], [2, { value: 2 }], [3, { value: 3 }]]);
    map.delete(2);
    map.set(2, { value: 2 });
    const seen = [];
    function child(n) {
        seen.push([n, map.size]);
        if (n !== 3) throw new Error("child " + n);
    }
    function parent(n, work) {
        seen.push([-n, map.size, work.length]);
        work.push(child, n);
    }
    assert.throws(() => unwind((items, work) => spreadMap(items, parent, work), map), { message: "child 1" });
    assert.deepEqual(seen, [[-2, 2, 2], [2, 2], [-3, 1, 2], [3, 1], [-1, 0, 2], [1, 0]]);
    assert.equal(map.size, 0);
});
