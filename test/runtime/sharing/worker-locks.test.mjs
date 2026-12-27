import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { moduleOf } from "../../support/foreign.mjs";
import { compile, execute, exercise, write } from "../../support/project.mjs";

test("a shared atomic has the specified array and preserves both ends of its domain", () => {
    const domains = [
        ["boolean", "Uint8Array", false, true],
        ["int8", "Int8Array", -128, 127], ["uint8", "Uint8Array", 0, 255],
        ["int16", "Int16Array", -32768, 32767], ["uint16", "Uint16Array", 0, 65535],
        ["int32", "Int32Array", -2147483648, 2147483647], ["uint32", "Uint32Array", 0, 4294967295],
        ["int64", "BigInt64Array", "-9223372036854775808n", "9223372036854775807n"],
        ["uint64", "BigUint64Array", "0n", "18446744073709551615n"],
    ];
    const names = domains.flatMap(([type]) => ["make_" + type, "get_" + type, "set_" + type]);
    const source = domains.map(([type]) => `
        export function make_${type}(n: ${type}): Atomic<${type}> { return new Atomic<${type}>(n); }
        export function get_${type}(a: Atomic<${type}>): ${type} { return a.load(); }
        export function set_${type}(a: Atomic<${type}>, n: ${type}): void { a.store(n); }
    `).join("");
    exercise(compile({ "main.ts": source }, { names, worker: true }), domains.map(([type, array, first, last]) => `{
        const cell = api.make_${type}(${first});
        assert.ok(cell instanceof ${array});
        assert.ok(cell.buffer instanceof SharedArrayBuffer);
        assert.equal(api.get_${type}(cell), ${first});
        api.set_${type}(cell, ${last});
        assert.equal(api.get_${type}(cell), ${last});
        assert.equal(Atomics.load(cell, 0), ${type === "boolean" ? 1 : last});
    }`).join(""));
});

const locks = `
    export function create(n: int32): Mutex<int32> { return new Mutex<int32>(n); }
    export function flag(): Atomic<int32> { return new Atomic<int32>(0); }
    export function mark(a: Atomic<int32>, n: int32): void { a.store(n); }
    export function observe(a: Atomic<int32>): int32 { return a.load(); }
    export function hold(m: Mutex<int32>, gate: Atomic<int32>): int32 {
        using guard = m.lock();
        guard.value += 1;
        while (gate.load() === 0) {}
        return guard.value;
    }
    export function update(m: Mutex<int32>, d: int32): int32 {
        using guard = m.lock();
        guard.value += 1;
        return guard.value / d;
    }
    export function pair(a: Mutex<int32>, b: Mutex<int32>): int32 {
        using first = a.lock();
        using second = b.lock();
        return first.value + second.value;
    }
`;
const names = ["create", "flag", "mark", "observe", "hold", "update", "pair"];

test("a contending worker reaches the wait, wakes after publication and retains a write on fault", () => {
    const { cwd, manifest } = compile({ "main.ts": locks }, { names, worker: true });
    const api = "./out/" + manifest.exports[0].module;
    write(cwd, "entrant.mjs", `
        import { parentPort, workerData, threadId } from "node:worker_threads";
        import assert from "node:assert/strict";
        import * as api from "${api}";
        const { mutex, gate, first } = workerData;
        if (first) {
            parentPort.postMessage(["owner", threadId]);
            parentPort.postMessage(["done", api.hold(mutex, gate)]);
        } else {
            const result = api.update(mutex, 1);
            assert.throws(() => api.pair(mutex, mutex), { category: "LockReentry" });
            assert.throws(() => api.update(mutex, 0), { category: "ZeroDivisor", operation: "Divide" });
            parentPort.postMessage(["done", result, api.update(mutex, 1)]);
        }
    `);
    const result = execute(cwd, `
        import { Worker } from "node:worker_threads";
        import { once } from "node:events";
        import assert from "node:assert/strict";
        import * as api from "${api}";
        const mutex = api.create(40), gate = api.flag();
        assert.equal(api.update(mutex, 1), 41);
        assert.throws(() => api.pair(mutex, mutex), { category: "LockReentry" });
        const launch = first => {
            const job = new Worker(new URL("./entrant.mjs", import.meta.url), {workerData:{mutex,gate,first}});
            return {job, exit:once(job, "exit")};
        };
        const a = launch(true);
        const [[tag, id]] = await once(a.job, "message");
        assert.equal(tag, "owner");
        const deadline = Date.now() + 5000;
        while (Atomics.load(mutex.owner, 0) !== id + 1) {
            assert.ok(Date.now() < deadline);
            await new Promise(setImmediate);
        }
        const b = launch(false);
        // A count of one proves a real waiter on this same word. Wake it
        // while a still owns the lock so the acquisition must retry.
        while (Atomics.notify(mutex.owner, 0, 1) !== 1) {
            assert.ok(Date.now() < deadline);
            await new Promise(setImmediate);
        }
        assert.equal(Atomics.load(mutex.owner, 0), id + 1);
        const replies = Promise.all([once(a.job, "message"), once(b.job, "message")]);
        assert.equal(api.observe(gate), 0);
        api.mark(gate, 1);
        assert.deepEqual(await replies, [[["done", 42]], [["done", 43, 45]]]);
        assert.deepEqual(await Promise.all([a.exit,b.exit]), [[0],[0]]);
        assert.equal(Atomics.load(mutex.owner, 0), 0);
    `);
    assert.equal(result.stdout, "");
});

// The output of a worker goes through the main thread, and here that one waits.
test("the main thread waits for a lock that a worker keeps while it starts and writes to the console", () => {
    const { cwd, manifest } = compile({ "main.ts": `
        import { say } from "./events.js";
        export function create(): Mutex<int32> { return new Mutex<int32>(1); }
        export function flag(): Atomic<int32> { return new Atomic<int32>(0); }
        export function observe(a: Atomic<int32>): int32 { return a.load(); }
        export function speak(m: Mutex<int32>, held: Atomic<int32>): void {
            using guard = m.lock();
            held.store(1);
            say(guard.value);
            guard.value += 1;
            say(guard.value);
        }
        export function take(m: Mutex<int32>): int32 { using guard = m.lock(); return guard.value; }
    `, ...moduleOf("events", [{ declaration: "say(n: int32): void", rules: { inputs: [{ escapes: "no" }] } }]),
    "events.mjs": "export function say(n) { console.log(n); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 50); }\n" },
    { names: ["create", "flag", "observe", "speak", "take"], worker: true });
    const api = "./out/" + manifest.exports[0].module;
    write(cwd, "speaker.mjs", `
        import { workerData } from "node:worker_threads";
        import { speak } from "${api}";
        speak(workerData.mutex, workerData.held);
    `);
    const { stdout } = execute(cwd, `
        import { Worker } from "node:worker_threads";
        import * as api from "${api}";
        const mutex = api.create(), held = api.flag();
        new Worker(new URL("./speaker.mjs", import.meta.url), { workerData: { mutex, held } });
        while (api.observe(held) === 0) {}
        if (api.take(mutex) !== 2) throw new Error("The main thread did not wait");
    `);
    assert.equal(stdout, "1\n2\n");
});

test("the worker path packs records and every active arm, including absence", () => {
    const fixture = name => readFileSync(new URL("../../../examples/resources/" + name + ".ts", import.meta.url), "utf8");
    const account = compile({ "main.ts": fixture("account") }, { names: ["open","pay","available"], worker: true });
    exercise(account, `
        const balance = api.open(50n);
        assert.ok(api.pay(balance, 8n));
        assert.equal(api.pay(balance, 100n), false);
        assert.equal(api.available(balance), 42n);
    `);
    const readings = compile({ "main.ts": fixture("readings") },
        { names: ["sensor","recordRaw","calibrate","temperature"], worker: true });
    exercise(readings, `
        const meter = api.sensor();
        assert.equal(api.temperature(meter), null);
        api.recordRaw(meter, 4200);
        assert.equal(api.temperature(meter), 42);
        api.calibrate(meter, 7.5);
        assert.equal(api.temperature(meter), 7.5);
    `);
});

test("a posted mutex with a number is the same one in both threads, and one with a list cannot be posted", () => {
    const { cwd, manifest } = compile({ "main.ts": locks + `
        export function names(): Mutex<string[]> { return new Mutex<string[]>(["a"]); }
        export function name(m: Mutex<string[]>, text: string): uint32 { using guard = m.lock(); guard.value.add(text); return guard.value.count; }
    ` }, { names: [...names, "names", "name"], worker: true });
    const api = "./out/" + manifest.exports[0].module;
    write(cwd, "other.mjs", `
        import { parentPort, workerData } from "node:worker_threads";
        import * as api from "${api}";
        parentPort.postMessage(api.update(workerData, 1));
    `);
    execute(cwd, `
        import { Worker } from "node:worker_threads";
        import { once } from "node:events";
        import assert from "node:assert/strict";
        import * as api from "${api}";
        const list = api.names(), number = api.create(1);
        assert.equal(api.name(list, "b"), 2);
        assert.throws(() => new Worker(new URL("./other.mjs", import.meta.url), { workerData: list }), { name: "DataCloneError" });
        assert.throws(() => structuredClone({ inside: [list] }), { name: "DataCloneError" });
        assert.deepEqual(await once(new Worker(new URL("./other.mjs", import.meta.url), { workerData: number }), "message"), [2]);
        assert.equal(api.update(number, 1), 3);
    `, true);
});

test("a worker mutex writes every element back and preserves an index above 65535", () => {
    const output = compile({ "main.ts": `
        export function create(n: uint64): Mutex<uint64[3]> { return new Mutex<uint64[3]>([0, n, 3]); }
        export function swap(m: Mutex<uint64[3]>, n: uint64): uint64 {
            using guard = m.lock();
            const before = guard.value[1];
            guard.value[1] = n;
            return before + guard.value[2];
        }
        export function empty(): Mutex<uint8[0]> { return new Mutex<uint8[0]>(new uint8[0]()); }
        export function reset(m: Mutex<uint8[0]>): void { using guard = m.lock(); guard.value = new uint8[0](); }
        export function index(n: Index<70000>): Mutex<Index<70000>> { return new Mutex<Index<70000>>(n); }
        export function read(m: Mutex<Index<70000>>): Index<70000> { using guard = m.lock(); return guard.value; }
    ` }, { names: ["create", "swap", "empty", "reset", "index", "read"], worker: true });
    exercise(output, `
        const m = api.create(1n << 63n);
        assert.ok(m.data.buffer instanceof SharedArrayBuffer);
        assert.equal(m.data.byteLength, 24);
        assert.equal(api.swap(m, 81n), (1n << 63n) + 3n);
        assert.deepEqual([0, 8, 16].map(offset => m.data.getBigUint64(offset, true)), [0n, 81n, 3n]);
        assert.equal(api.swap(m, 2n), 84n);
        const empty = api.empty();
        assert.equal(empty.data.byteLength, 0);
        api.reset(empty);
        assert.equal(Atomics.load(empty.owner, 0), 0);
        const index = api.index(65537);
        assert.equal(index.data.byteLength, 4);
        assert.equal(index.data.getUint32(0, true), 65537);
        assert.equal(api.read(index), 65537);
    `);
});
