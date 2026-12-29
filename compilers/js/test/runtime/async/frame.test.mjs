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

test("a rejected result after retirement is observed without waking the frame", async () => {
    const trace = [];
    const task = Promise.withResolvers();
    const { end } = root(task.promise, trace);
    end();
    task.reject(Error("late"));
    await new Promise(setImmediate);
    assert.deepEqual(trace, ["wake end", "stop end"]);
});

test("a failed end of a late value reaches the package as a new delivery on the same owner", async () => {
    const owner = {};
    const task = Promise.withResolvers();
    const failure = Error("end");
    const tickets = [];
    const events = [];
    function admit(poll, end, independent, actual) {
        assert.equal(actual, owner);
        assert.equal(independent, false);
        const ticket = tickets.push({ poll, end });
        return {
            wake: Object.assign(() => events.push("wake " + ticket), {
                release: () => events.push("end wake " + ticket),
            }),
            stop: Object.assign(() => assert.fail("unexpected stop"), {
                release: () => events.push("end stop " + ticket),
            }),
        };
    }
    background(
        task.promise,
        (value, actual) => {
            assert.equal(actual, owner);
            events.push(value);
            throw failure;
        },
        admit,
        owner,
    );
    tickets[0].end();
    task.resolve(17);
    await new Promise(setImmediate);
    assert.equal(tickets.length, 2);
    assert.throws(tickets[1].poll, error => error === failure);
    tickets[1].end();
    assert.deepEqual(events, ["end wake 1", "end stop 1", 17, "wake 2", "end wake 2", "end stop 2"]);
});

test("a closed owner can refuse the late delivery without a second end or an unhandled rejection", async () => {
    const task = Promise.withResolvers();
    let end;
    const seen = [];
    background(
        task.promise,
        value => {
            seen.push(value);
            throw Error("end");
        },
        (poll, close) => {
            if (end) {
                throw Error("Executor ended");
            }
            end = close;
            return { stop() {}, wake() {} };
        },
        {},
    );
    end();
    task.resolve(23);
    await new Promise(setImmediate);
    assert.deepEqual(seen, [23]);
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
