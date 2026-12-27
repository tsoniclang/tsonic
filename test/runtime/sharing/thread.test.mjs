import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { Worker } from "node:worker_threads";
import { load, Program } from "../../program/build.mjs";
import { run } from "../../program/run.mjs";

test.before(load);

// Functions that make, copy, watch, upgrade and release a `Shared` of the type.
function handles(payload) {
    const program = new Program(), type = payload(program);
    const shared = program.shared(type), weak = program.weak(type), maybe = program.union(shared, program.absence);
    program.cleanup(type);
    program.cleanup(shared);
    program.cleanup(maybe, [["arm", shared]]);
    const give = (code, name, result, value) => { const out = code.output(result); code.leave(out, value); code.done(name, out); };
    const make = program.code(), from = make.input(type);
    give(make, "make", shared, make.builtIn("shared", shared, [make.move(make.temporary(type), [from])], make.temporary(shared)));
    const again = program.code();
    give(again, "again", shared, again.copy(again.temporary(shared), [again.input(shared, "read")]));
    const watch = program.code(), seen = watch.input(shared, "read");
    give(watch, "watch", weak, watch.builtIn("weaken", shared, [seen], watch.temporary(weak)));
    const upgrade = program.code(), watcher = upgrade.input(weak);
    give(upgrade, "upgrade", maybe, upgrade.builtIn("upgrade", weak, [watcher], upgrade.temporary(maybe)));
    const drop = program.code(), it = drop.input(maybe);
    drop.scope(() => drop.end());
    drop.facts({ exits: [[[drop.last() - 1, "left", [{ place: [it], type: maybe }]]]] });
    drop.done("drop");
    return program;
}
test("the main thread counts owners with a number", async context => {
    const { api, text } = await run(handles(program => program.task(program.int32)));
    const task = Promise.resolve(1), observer = context.mock.method(task, "catch");
    const first = api.make(task), second = api.again(first), watcher = api.watch(first);
    api.drop(first);
    const third = api.upgrade(watcher);
    api.drop(second);
    assert.equal(observer.mock.callCount(), 0);
    api.drop(third);
    assert.equal(observer.mock.callCount(), 1);
    assert.equal(api.upgrade(watcher), null);
    assert.doesNotMatch(text, /Across|keepLocal/);
});

test("a value that has to stay in its thread cannot be posted, and its owners are counted with a number", async context => {
    const program = handles(program => program.task(program.int32));
    program.forWorker();
    const { api, text } = await run(program);
    const task = Promise.resolve(1), observer = context.mock.method(task, "catch");
    const first = api.make(task), second = api.again(first);
    assert.throws(() => structuredClone(first), { name: "DataCloneError" });
    assert.throws(() => structuredClone({ inside: [api.watch(first)] }), { name: "DataCloneError" });
    api.drop(first);
    assert.equal(observer.mock.callCount(), 0);
    api.drop(second);
    assert.equal(observer.mock.callCount(), 1);
    assert.doesNotMatch(text, /Across/);
});

test("threads that copy, upgrade and release the same value release it once", async () => {
    const program = handles(program => {
        const { int32 } = program;
        return program.record("File", { cell: program.atomic(int32), number: int32 });
    });
    program.forWorker();
    const { api, path, text } = await run(program);
    assert.doesNotMatch(text, /keepLocal/);
    const source = `import { parentPort, workerData } from "node:worker_threads";
        import { again, drop, upgrade, watch } from "file://${path}";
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
