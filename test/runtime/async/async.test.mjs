import assert from "node:assert/strict";
import { test } from "node:test";
import { asyncItems, itemsOf } from "../../../dist/runtime/iterable.mjs";
import { abandon, observed, returnIterator } from "../../../dist/runtime/library.mjs";

test("observation preserves the original promise and its early failure", async () => {
    const cause = new Error("early");
    const task = Promise.reject(cause);
    assert.equal(observed(task), task);
    await new Promise(setImmediate);
    await assert.rejects(task, error => error === cause);
});

test("a late result has one release, even if cleanup itself fails", async () => {
    const seen = [];
    const release = item => { seen.push(item); throw new Error("late"); };
    const pending = Promise.withResolvers();
    abandon(pending.promise, release);
    abandon(Promise.reject("error"), release);
    abandon(Promise.reject("error"), null);
    assert.deepEqual(seen, []);
    pending.resolve(3);
    await new Promise(setImmediate);
    assert.deepEqual(seen, [3]);
});

test("return of an async sequence waits for the pending request", async () => {
    const events = [], gate = Promise.withResolvers();
    async function* body() {
        try { yield await gate.promise; }
        finally { events.push("closed"); throw new Error("abandoned"); }
    }
    const iterator = body();
    const first = iterator.next();
    returnIterator(iterator);
    assert.deepEqual(events, []);
    gate.resolve(9);
    assert.deepEqual(await first, { value: 9, done: false });
    await new Promise(setImmediate);
    assert.deepEqual(events, ["closed"]);
    assert.equal((await iterator.next()).done, true);
});

test("converted iterators return their source once, also on a conversion error", async () => {
    let closed = 0;
    function* source() { try { yield 1; yield 2; } finally { closed++; } }
    const sync = itemsOf(source(), n => n * 3);
    assert.equal(sync.next().value, 3);
    assert.deepEqual(sync.return(6), { value: 6, done: true });
    const converted = asyncItems(source(), n => n * 4);
    assert.equal((await converted.next()).value, 4);
    assert.deepEqual(await converted.return(7), { value: 7, done: true });
    const broken = asyncItems(source(), () => { throw new Error("conversion"); });
    await assert.rejects(broken.next(), /conversion/);
    assert.equal(closed, 3);
});

test("a hundred thousand converted items need no more stack than one", async () => {
    async function* sequence() { for (let i = 0; i < 100000; i++) yield i; }
    let sum = 0;
    for await (const n of asyncItems(sequence(), value => value + 1)) sum += n;
    assert.equal(sum, 5000050000);
});
