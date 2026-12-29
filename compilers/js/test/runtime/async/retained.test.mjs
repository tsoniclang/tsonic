import assert from "node:assert/strict";
import { test } from "node:test";
import { abandon, background, closeWait, observed, retainTask, takeTask } from "../../../dist/runtime/library.mjs";

function frame() {
    const trace = [];
    const owner = {};
    const root = { trace, owner };
    root.admit = (poll, end, independent, actual) => {
        assert.equal(independent, false);
        assert.equal(owner, actual);
        trace.push("admit");
        root.poll = poll;
        root.end = end;
        root.stop = Object.assign(
            actual => {
                assert.equal(actual, owner);
                trace.push("stop");
                end();
            },
            {
                release: actual => {
                    assert.equal(actual, owner);
                    trace.push("release stop");
                },
            },
        );
        return {
            stop: root.stop,
            wake: Object.assign(() => trace.push("wake"), {
                release: actual => {
                    assert.equal(actual, owner);
                    trace.push("release wake");
                },
            }),
        };
    };
    return root;
}

test("a stored result moves through a record without a second admission or a new promise", async () => {
    const root = frame();
    const promise = Object.freeze(Promise.resolve(12));
    const box = { task: retainTask(promise, null, root.admit, root.owner) };
    const held = retainTask(observed(box.task), null, root.admit, root.owner);
    assert.equal(held, box.task);
    assert.equal(root.poll(), false);
    await Promise.resolve();
    assert.equal(root.poll(), true);
    root.end();
    root.end();
    assert.equal(takeTask(held), promise);
    assert.equal(await promise, 12);
    assert.deepEqual(root.trace, ["admit", "wake", "release wake", "release stop"]);
});

test("a failed result survives polling and observer retirement", async () => {
    const root = frame();
    const error = Error("failed");
    const promise = Promise.reject(error);
    const held = retainTask(promise, null, root.admit, root.owner);
    await new Promise(setImmediate);
    assert.equal(root.poll(), true);
    root.end();
    await assert.rejects(takeTask(held), e => e === error);
});

test("await disarms before synchronous retirement and late delivery cannot wake or close", async () => {
    const root = frame();
    const { promise, resolve } = Promise.withResolvers();
    promise[closeWait] = () => assert.fail("await cancelled");
    const held = retainTask(promise, null, root.admit, root.owner);
    assert.equal(takeTask(held), promise);
    root.end();
    resolve(1);
    assert.equal(await promise, 1);
    assert.deepEqual(root.trace, ["admit", "stop", "release wake", "release stop"]);
});

test("an ordinary end retires the observer and closes the owned subscription once", async () => {
    const root = frame();
    const { promise, resolve } = Promise.withResolvers();
    promise[closeWait] = () => root.trace.push("close");
    const held = retainTask(promise, null, root.admit, root.owner);
    abandon(held, value => root.trace.push(value));
    resolve(7);
    await Promise.resolve();
    assert.deepEqual(root.trace, ["admit", "stop", "release wake", "release stop", "close", 7]);
});

test("a background handoff gives the stop right exclusively to its caller", async () => {
    const root = frame();
    const held = retainTask(Promise.resolve(), null, root.admit, root.owner);
    const stop = background(held, null, root.admit, root.owner, true);
    assert.equal(stop, root.stop);
    await Promise.resolve();
    assert.equal(root.poll(), true);
    root.end();
    assert.deepEqual(root.trace, ["admit", "stop", "release wake", "release stop", "admit", "wake", "release wake"]);
    stop.release(root.owner);
    assert.equal(root.trace.at(-1), "release stop");
});

test("refusal closes the subscription and stores the final failure without losing a late result", async () => {
    for (const fails of [false, true]) {
        const error = Error("admission"),
            cleanup = Error("end");
        const trace = [];
        const promise = Promise.resolve(3);
        promise[closeWait] = () => {
            trace.push("close");
            if (fails) {
                throw cleanup;
            }
        };
        const owner = {};
        const held = retainTask(
            promise,
            (value, actual) => {
                assert.equal(actual, owner);
                trace.push(value);
            },
            () => {
                throw error;
            },
            owner,
        );
        await assert.rejects(takeTask(held), e => e === (fails ? cleanup : error));
        assert.deepEqual(trace, ["close", 3]);
    }
});
