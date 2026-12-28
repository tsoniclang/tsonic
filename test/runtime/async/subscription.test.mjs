import assert from "node:assert/strict";
import { test } from "node:test";
import { abandon, microtask, startBackground } from "../../../dist/runtime/library.mjs";
import { suspend } from "../../../dist/runtime/suspension.mjs";

test("an early outcome cannot survive registration failure", async () => {
    const trace = [], original = new Error("entry");
    let late;
    const kept = name => Object.assign(() => trace.push(name), { release() { trace.push("end " + name); } });
    assert.throws(() => suspend(resume => {
        late = resume;
        resume(null);
        throw original;
    }, kept("detach"), kept("question")), error => error === original);
    late(null);
    await Promise.resolve();
    assert.deepEqual(trace, ["end detach", "end question"]);
});

test("the first signal wins and detach can replace a failure", async () => {
    const trace = [], failure = new Error("detach");
    const result = suspend(resume => {
        resume(null);
        resume(new Error("late"));
        trace.push("registered");
    }, () => trace.push("detach"));
    trace.push("returned");
    await result;
    assert.deepEqual(trace, ["registered", "returned", "detach"]);
    await assert.rejects(suspend(resume => resume(new Error("input")), () => { throw failure; }), error => error === failure);
});

test("closing before delivery and recursive close leave a second wait intact", async () => {
    let stop, count = 0, late;
    const first = suspend(resume => { late = resume; resume(null); }, () => { count++; stop(); });
    const second = suspend(resume => resume(null), () => { count++; });
    first.then(() => assert.fail("delivered after close"));
    stop = startBackground(first);
    stop();
    late(null);
    stop();
    await second;
    assert.equal(count, 2);
    const failure = new Error("close");
    const third = suspend(() => {}, () => { throw failure; });
    assert.throws(() => abandon(third, null), error => error === failure);
    abandon(third, null);
});

test("a microtask releases its capture and joins the existing queue", async () => {
    const trace = [];
    const first = () => { trace.push("a"); microtask(() => trace.push("c")); };
    first.release = () => trace.push("end");
    microtask(first);
    microtask(() => trace.push("b"));
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(trace, ["a", "end", "b", "c"]);
});
