import assert from "node:assert/strict";
import { test } from "node:test";
import { background, closeWait } from "../../../dist/runtime/library.mjs";

function root(task, trace) {
    const owner = {};
    let poll, end;
    const receive = (value, actual) => {
        assert.equal(actual, owner);
        trace.push(value);
    };
    const admit = (resume, close, independent, actual) => {
        assert.equal(actual, owner);
        assert.equal(independent, false);
        poll = resume;
        end = close;
        return {
            stop: Object.assign(() => assert.fail("unexpected stop"), { release: () => trace.push("stop end") }),
            wake: Object.assign(() => trace.push("wake"), { release: () => trace.push("wake end") }),
        };
    };
    background(task, receive, admit, owner);
    return { poll, end };
}

test("one selected admission per root and one consumption on completion", async () => {
    const trace = [];
    const { poll, end } = root(Promise.resolve("ready"), trace);
    assert.equal(poll(), false);
    await Promise.resolve();
    assert.deepEqual(trace, ["wake"]);
    assert.equal(poll(), true);
    end();
    end();
    assert.deepEqual(trace, ["wake", "ready", "wake end", "stop end"]);
});

test("an unread outcome and a late outcome each have one owner", async () => {
    for (const late of [false, true]) {
        const trace = [];
        const { promise, resolve } = Promise.withResolvers();
        promise[closeWait] = () => trace.push("close");
        const { end } = root(promise, trace);
        if (late) {
            end();
        }
        resolve(17);
        await Promise.resolve();
        end();
        assert.deepEqual(trace, late ? ["close", "wake end", "stop end", 17] : ["wake", 17, "wake end", "stop end"]);
    }
});

test("retirement hands an unread failure to the frame after releasing both rights", async () => {
    const trace = [];
    const failure = Error("failure");
    const { end } = root(Promise.reject(failure), trace);
    await Promise.resolve();
    assert.throws(end, error => error === failure);
    end();
    assert.deepEqual(trace, ["wake", "wake end", "stop end"]);
});

test("rejected admission closes a pending task and observes late ownership", async () => {
    const trace = [];
    const task = Promise.resolve(4);
    task[closeWait] = () => trace.push("close");
    assert.throws(
        () =>
            background(
                task,
                n => trace.push(n),
                () => {
                    throw Error("admit");
                },
                {},
            ),
        /admit/,
    );
    await Promise.resolve();
    assert.deepEqual(trace, ["close", 4]);
});
