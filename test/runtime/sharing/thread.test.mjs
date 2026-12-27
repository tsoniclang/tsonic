import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { Worker } from "node:worker_threads";
import { run } from "../../support/source.mjs";

function handles(payload, definitions = "") {
    return `${definitions}
        type Value = ${payload};
        export function make(value: owned<Value>): Shared<Value> { return new Shared<Value>(move(value)); }
        export function again(it: Shared<Value>): Shared<Value> { return copy(it); }
        export function watch(it: Shared<Value>): Weak<Value> { return it.weak(); }
        export function upgrade(it: Weak<Value>): Shared<Value> | null { return it.upgrade(); }
        export function drop(it: owned<Shared<Value> | null>): void {}
        export function end(it: owned<Shared<Value>>): void {}`;
}

test("the main thread counts owners with a number", async context => {
    const { api, text } = await run(handles("Task<int32>"));
    const task = Promise.resolve(1), observer = context.mock.method(task, "catch");
    const first = api.make(task), observed = observer.mock.callCount();
    assert.equal(observed, 1);
    const second = api.again(first), watcher = api.watch(first);
    api.drop(first);
    const third = api.upgrade(watcher);
    api.drop(second);
    assert.equal(observer.mock.callCount(), observed);
    api.drop(third);
    assert.equal(observer.mock.callCount(), observed + 1);
    assert.equal(api.upgrade(watcher), null);
    assert.doesNotMatch(text, /Across|keepLocal/);
});

test("a value that has to stay in its thread cannot be posted, and its owners are counted with a number", async context => {
    const program = handles("Task<int32>");
    const { api, text } = await run(program, { worker: true });
    const task = Promise.resolve(1), observer = context.mock.method(task, "catch");
    const first = api.make(task), observed = observer.mock.callCount();
    assert.equal(observed, 1);
    const second = api.again(first);
    assert.throws(() => structuredClone(first), { name: "DataCloneError" });
    assert.throws(() => structuredClone({ inside: [api.watch(first)] }), { name: "DataCloneError" });
    api.drop(first);
    assert.equal(observer.mock.callCount(), observed);
    api.drop(second);
    assert.equal(observer.mock.callCount(), observed + 1);
    assert.doesNotMatch(text, /Across/);
});

test("threads that copy, upgrade and release the same value release it once", async () => {
    const program = handles("File", "type File = { cell: Atomic<int32>, number: int32 };");
    const { api, path, text } = await run(program, { worker: true });
    assert.doesNotMatch(text, /keepLocal/);
    const source = `import { parentPort, workerData } from "node:worker_threads";
        import { again, drop, upgrade, watch } from "${path}";
        const { handle, start, rounds } = workerData, watcher = watch(handle);
        Atomics.wait(start, 0, 0);
        let refused = 0;
        for (let round = 0; round < rounds; round += 1) {
            const second = again(handle), third = upgrade(watcher);
            if (third === null) refused += 1; else drop(third);
            drop(second);
        }
        drop(handle);
        let late = 0;
        for (let more = upgrade(watcher); more !== null; more = upgrade(watcher)) { late += 1; drop(more); }
        parentPort.postMessage({ refused, value: handle.value.number });`;
    const file = { cell: null, number: 7 }, handle = api.make(file), start = new Int32Array(new SharedArrayBuffer(4));
    const workers = [1, 2, 3].map(() => new Worker(new URL("data:text/javascript," + encodeURIComponent(source)),
        { workerData: { handle: api.again(handle), start, rounds: 20000 } }));
    const answers = Promise.all(workers.map(async worker => (await Promise.all([once(worker, "message"), once(worker, "exit")]))[0][0]));
    await Promise.all(workers.map(worker => once(worker, "online")));
    Atomics.store(start, 0, 1);
    Atomics.notify(start, 0);
    const watcher = api.watch(handle);
    api.drop(handle);
    assert.deepEqual(await answers, [1, 2, 3].map(() => ({ refused: 0, value: 7 })));
    assert.equal(api.upgrade(watcher), null);
    assert.equal(Atomics.load(handle.owners, 0), 0n);
});
