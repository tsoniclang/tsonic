import assert from "node:assert/strict";
import { test } from "node:test";
import { abandon, closeWait, microtask } from "../../../dist/runtime/library.mjs";
import { suspend } from "../../../dist/runtime/suspension.mjs";

test("suspension transfers the inputs and releases the selected stop after delivery", async () => {
    const owner = {},
        register = () => {},
        detach = () => {},
        question = () => true;
    const trace = [];
    let deliver;
    const task = suspend(
        register,
        detach,
        question,
        (r, d, q, resume, executor) => {
            assert.equal(r, register);
            assert.equal(d, detach);
            assert.equal(q, question);
            assert.equal(executor, owner);
            deliver = resume;
            return Object.assign(() => assert.fail("called stop after delivery"), {
                release(actual) {
                    assert.equal(actual, owner);
                    trace.push("end");
                },
            });
        },
        owner,
    );
    const stale = task[closeWait];
    deliver(null);
    deliver(Error("late"));
    stale();
    await task;
    assert.deepEqual(trace, ["end"]);
});

test("retire before recursive close, suppress late delivery and preserve a second wait", async () => {
    let count = 0,
        late,
        resume;
    const owner = {};
    const first = suspend(
        null,
        null,
        null,
        (_r, _d, _q, deliver) => {
            late = deliver;
            return Object.assign(
                actual => {
                    assert.equal(actual, owner);
                    count++;
                    stop();
                },
                {
                    release() {
                        count++;
                    },
                },
            );
        },
        owner,
    );
    const second = suspend(
        null,
        null,
        null,
        (_r, _d, _q, deliver) => {
            resume = deliver;
            return () => assert.fail();
        },
        owner,
    );
    first.then(() => assert.fail("delivered after close"));
    const stop = first[closeWait];
    stop();
    late(null);
    stop();
    resume(null);
    await second;
    assert.equal(count, 2);
});

test("registration, failed delivery, release and close take their own exits", async () => {
    const failure = Error("install");
    const entry = (_r, _d, _q, deliver) => {
        queueMicrotask(() => deliver(Error("delivery")));
        return () => assert.fail();
    };
    assert.throws(
        () =>
            suspend(
                null,
                null,
                null,
                () => {
                    throw failure;
                },
                {},
            ),
        error => error === failure,
    );
    await assert.rejects(suspend(null, null, null, entry, {}), /delivery/);
    const ending = (...args) =>
        Object.assign(entry(...args), {
            release() {
                throw Error("end");
            },
        });
    await assert.rejects(suspend(null, null, null, ending, {}), /end/);
    const task = suspend(
        null,
        null,
        null,
        () => () => {
            throw Error("close");
        },
        {},
    );
    assert.throws(() => abandon(task, null), /close/);
    abandon(task, null);
});

test("a microtask releases its capture and joins the existing queue", async () => {
    const trace = [];
    const first = () => {
        trace.push("a");
        microtask(() => trace.push("c"));
    };
    first.release = () => trace.push("end");
    microtask(first);
    microtask(() => trace.push("b"));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(trace, ["a", "end", "b", "c"]);
});
