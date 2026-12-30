import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { asyncItems, guardInputs, guardSequence, itemsOf } from "../../../dist/runtime/iterable.mjs";
import { abandon, background, errorFrom, observed, returnIterator } from "../../../dist/runtime/library.mjs";

test("observation preserves the original promise and its early failure", async () => {
    const cause = new Error("early");
    const task = Promise.reject(cause);
    assert.equal(observed(task), task);
    await new Promise(setImmediate);
    await assert.rejects(task, error => error === cause);
});

test("a late result has one release, even if cleanup itself fails", async () => {
    const seen = [];
    const release = item => {
        seen.push(item);
        throw new Error("late");
    };
    const pending = Promise.withResolvers();
    abandon(pending.promise, release);
    abandon(Promise.reject("error"), release);
    abandon(Promise.reject("error"), null);
    assert.deepEqual(seen, []);
    pending.resolve(3);
    await new Promise(setImmediate);
    assert.deepEqual(seen, [3]);
});

function checkLateReturn(body) {
    const library = new URL("../../../dist/runtime/library.mjs", import.meta.url);
    const iterable = new URL("../../../dist/runtime/iterable.mjs", import.meta.url);
    const source = `
        import assert from "node:assert/strict";
        import { returnIterator } from ${JSON.stringify(library.href)};
        import { asyncItems } from ${JSON.stringify(iterable.href)};
        ${body}
    `;
    const child = spawnSync(
        process.execPath,
        ["--max-old-space-size=128", "--unhandled-rejections=throw", "--input-type=module", "-e", source],
        { encoding: "utf8" },
    );
    assert.ifError(child.error);
    assert.equal(child.status, 0, child.stderr);
}

test("a nonwaiting return queues behind next and leaves a late rejection to Node", () => {
    checkLateReturn(`
        const events = [], gate = Promise.withResolvers();
        const failure = new Error("abandoned");
        process.once("unhandledRejection", reason => {
            assert.equal(reason, failure);
            events.push("reported");
        });
        async function* body() {
            try {
                yield await gate.promise;
            } finally {
                events.push("closed");
                throw failure;
            }
        }
        const iterator = body();
        const first = iterator.next();
        assert.equal(returnIterator(iterator), undefined);
        assert.deepEqual(events, []);
        gate.resolve(9);
        assert.deepEqual(await first, { value: 9, done: false });
        await new Promise(setImmediate);
        assert.deepEqual(events, ["closed", "reported"]);
        assert.equal((await iterator.next()).done, true);
    `);
});

test("a waiting end skips only a missing method and calls a present method once on its owner", async () => {
    const seen = [];
    const sequence = {
        get return() {
            seen.push("get");
            return function () {
                assert.equal(this, sequence);
                seen.push("return");
            };
        },
        [Symbol.asyncIterator]() {
            assert.fail("opened");
        },
    };
    assert.equal(returnIterator({}, true), undefined);
    const pending = returnIterator(sequence, true);
    assert.ok(pending instanceof Promise);
    assert.equal(await pending, undefined);
    assert.deepEqual(seen, ["get", "return"]);
    const failure = new Error("close");
    for (const wait of [false, true]) {
        assert.throws(
            () =>
                returnIterator(
                    {
                        return() {
                            throw failure;
                        },
                    },
                    wait,
                ),
            error => error === failure,
        );
    }
});

test("converted iterators return their source once, also on a conversion error", async () => {
    let closed = 0;
    function* source() {
        try {
            yield 1;
            yield 2;
        } finally {
            closed++;
        }
    }
    const sync = itemsOf(source(), n => n * 3);
    assert.equal(sync.next().value, 3);
    assert.deepEqual(sync.return(6), { value: 6, done: true });
    const converted = asyncItems(source(), n => n * 4);
    assert.equal((await converted.next()).value, 4);
    assert.deepEqual(await converted.return(7), { value: 7, done: true });
    const broken = asyncItems(source(), () => {
        throw new Error("conversion");
    });
    await assert.rejects(broken.next(), /conversion/);
    assert.equal(closed, 3);
});

test("a hundred thousand converted items need no more stack than one", async () => {
    async function* sequence() {
        for (let i = 0; i < 100000; i++) {
            yield i;
        }
    }
    let sum = 0;
    for await (const n of asyncItems(sequence(), value => value + 1)) {
        sum += n;
    }
    assert.equal(sum, 5000050000);
});

test("an unopened producer ends its transferred input synchronously, once even on a failed end", async () => {
    const log = [];
    const id = value => value;
    for (const wrap of [id, value => asyncItems(value, id)]) {
        const iterator = wrap(
            guardInputs(
                null,
                () => assert.fail("opened"),
                input => {
                    log.push(input);
                    returnIterator(iterator);
                    throw new Error("last end");
                },
            ),
        );
        assert.throws(() => returnIterator(iterator), /last end/);
        returnIterator(iterator);
        assert.deepEqual(await iterator.next(), { done: true, value: undefined });
        assert.deepEqual(await iterator.return(7), { done: true, value: 7 });
    }
    assert.deepEqual(log, [null, null]);
});

test("unopened public return reports a failing end and consumes it once", async () => {
    for (const fail of [false, true]) {
        let ends = 0;
        const it = guardInputs(
            3,
            () => assert.fail("opened"),
            n => {
                ends += n;
                if (fail) {
                    throw new Error("end");
                }
            },
        );
        assert.equal(it[Symbol.asyncIterator](), it);
        const request = it.return(Promise.resolve(6));
        assert.equal(ends, 3);
        if (fail) {
            await assert.rejects(request, /end/);
        } else {
            assert.deepEqual(await request, { done: true, value: 6 });
        }
        await it.return();
        assert.equal(ends, 3);
    }
});

test("first next transfers exactly once and native return queues behind the pending request", async () => {
    const gate = Promise.withResolvers(),
        seen = [];
    async function* rows(input) {
        seen.push(input);
        try {
            yield await gate.promise;
        } finally {
            seen.push("end");
        }
    }
    const it = asyncItems(
        guardInputs(1, rows, () => assert.fail("unopened")),
        n => n + 1,
    );
    const first = it.next(),
        closing = it.return(7);
    assert.deepEqual(seen, [1]);
    gate.resolve(4);
    assert.deepEqual(await first, { done: false, value: 5 });
    assert.deepEqual(await closing, { done: true, value: 7 });
    assert.deepEqual(seen, [1, "end"]);
});

test("unread converted foreign bytes forward optional return without opening the source", async () => {
    const seen = [];
    const sequence = {
        [Symbol.asyncIterator]() {
            assert.fail("opened");
        },
        async return() {
            await null;
            seen.push("end");
            throw new Error("close");
        },
    };
    const convert = data => ({ data, count: data.length });
    const it = asyncItems(sequence, convert);
    await assert.rejects(returnIterator(it, true), /close/);
    await it.return();
    assert.deepEqual(seen, ["end"]);
    checkLateReturn(`
        const failure = new Error("close");
        const events = [];
        process.once("unhandledRejection", reason => {
            assert.equal(reason, failure);
            events.push("reported");
        });
        const sequence = {
            [Symbol.asyncIterator]() { assert.fail("opened"); },
            async return() { await null; events.push("end"); throw failure; },
        };
        returnIterator(asyncItems(sequence, data => ({ data, count: data.length })));
        await new Promise(setImmediate);
        assert.deepEqual(events, ["end", "reported"]);
    `);
});

test("synchronous item conversion closes once with the last failure", () => {
    const seen = [];
    function* rows() {
        try {
            yield 1;
        } finally {
            seen.push("closed");
            throw new Error("last");
        }
    }
    const it = itemsOf(rows(), () => {
        throw new Error("conversion");
    });
    assert.throws(() => it.next(), /last/);
    it.return();
    assert.deepEqual(seen, ["closed"]);
});

test("conversion closes the actual iterator and preserves an async body failure", async () => {
    const seen = [];
    const source = {
        [Symbol.asyncIterator]() {
            seen.push("opened");
            return {
                next: async () => ({ done: false, value: 2 }),
                return: async () => {
                    seen.push("closed");
                    throw new Error("close");
                },
            };
        },
    };
    const change = () => {
        throw new Error("body");
    };
    const unread = asyncItems(source, change);
    await unread.return();
    assert.deepEqual(seen, []);
    const it = asyncItems(source, change);
    await assert.rejects(it.next(), /body/);
    await it.return();
    assert.deepEqual(seen, ["opened", "closed"]);
});

test("a failing async next consumes the producer without a second return", async () => {
    let returns = 0;
    const source = {
        [Symbol.asyncIterator]() {
            return this;
        },
        async next() {
            throw new Error("next");
        },
        async return() {
            returns++;
        },
    };
    const it = asyncItems(source, value => value);
    await assert.rejects(it.next(), /next/);
    await it.return();
    assert.equal(returns, 0);
});

test("the delivering await snapshots a foreign message after observation", async () => {
    const error = new TypeError("early");
    const task = observed(Promise.reject(error));
    await new Promise(setImmediate);
    error.message = "late";
    try {
        await task;
        assert.fail("task fulfilled");
    } catch (reason) {
        const delivered = errorFrom(reason);
        error.message = "after";
        assert.equal(delivered.message, "late");
        assert.equal(errorFrom(delivered), delivered);
        assert.equal(delivered.cause, error);
    }
});

test("a rejected task or failed result end throws its original error to the frame once", async () => {
    for (const fail of [true, false]) {
        const failure = new Error(fail ? "task" : "release");
        const task = fail ? Promise.reject(failure) : Promise.resolve(7);
        let poll,
            end,
            wakes = 0,
            releases = 0;
        function admit(resume, close) {
            poll = resume;
            end = close;
            return {
                stop() {},
                wake() {
                    wakes++;
                },
            };
        }
        background(
            task,
            value => {
                assert.equal(value, 7);
                releases++;
                throw failure;
            },
            admit,
            {},
        );
        await Promise.resolve();
        assert.equal(wakes, 1);
        assert.throws(poll, error => error === failure);
        end();
        end();
        assert.equal(releases, fail ? 0 : 1);
    }
});

test("a synchronous unopened sequence gives up the inputs before calling a failing end", () => {
    const failure = new Error("close");
    const sequence = guardSequence(
        () => assert.fail("opened"),
        () => {
            assert.deepEqual(sequence.return(7), { done: true, value: 7 });
            throw failure;
        },
    );
    assert.equal(sequence[Symbol.iterator](), sequence);
    assert.throws(
        () => sequence.return(1),
        error => error === failure,
    );
    assert.deepEqual(sequence.return(2), { done: true, value: 2 });
    assert.deepEqual(sequence.next(), { done: true, value: undefined });
});

test("closing a synchronous sequence before opening runs only its selected input ends", () => {
    let count = 0;
    const sequence = guardSequence(
        () => assert.fail("opened"),
        () => ++count,
    );
    assert.deepEqual(sequence.return(3), { done: true, value: 3 });
    assert.deepEqual(sequence.return(4), { done: true, value: 4 });
    assert.deepEqual([...sequence], []);
    assert.equal(count, 1);
});

test("after opening, synchronous return delegates through a yielding finally", () => {
    let opened = 0;
    const sequence = guardSequence(
        function* body() {
            opened++;
            try {
                yield 1;
            } finally {
                yield 2;
            }
        },
        () => assert.fail("closed before opening"),
    );
    assert.equal(opened, 0);
    assert.deepEqual(sequence.next(), { done: false, value: 1 });
    assert.deepEqual(sequence.return(3), { done: false, value: 2 });
    assert.deepEqual(sequence.next(), { done: true, value: 3 });
    assert.deepEqual(sequence.next(), { done: true, value: undefined });
    assert.equal(opened, 1);
});
