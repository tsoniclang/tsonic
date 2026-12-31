import assert from "node:assert/strict";
import { test } from "node:test";
import { examples, native } from "../../support/run-text.mjs";

const cases = await examples("concurrency/waiting/wait-and-close");

test("a sequence closes the regions around each of its suspensions", async () => {
    const api = await native(cases["sequence-regions-at-suspensions"], ["events", "leaves", "nested", "takeLeaves"]);
    const events = (...expected) => assert.deepEqual(api.events(), expected);
    events();
    function advance(sequence, values, ...ended) {
        for (const value of values) {
            assert.deepEqual(sequence.next(), { done: false, value });
        }
        assert.deepEqual(sequence.return(), { done: true, value: undefined });
        assert.equal(sequence.next().done, true);
        events(...ended);
    }
    advance(api.leaves(), []);
    advance(api.leaves(), [1], 11, 1);
    // Closing at the second yield propagates the finalizer error after releasing the token.
    const leaves = api.leaves();
    assert.deepEqual(leaves.next(), { done: false, value: 1 });
    assert.deepEqual(leaves.next(), { done: false, value: 2 });
    assert.throws(() => leaves.return(), { message: "stop" });
    assert.equal(leaves.next().done, true);
    events(11, 1, 12, 2);
    // Only the handler around the consuming loop records 99.
    assert.deepEqual(api.takeLeaves(2), [1, 2]);
    events(11, 1, 12, 2, 99);
    advance(api.nested(), []);
    advance(api.nested(), [1], 11, 1);
    advance(api.nested(), [1, 2], 12, 2, 11, 1);
    advance(api.nested(), [1, 2, 3], 12, 2, 11, 1);
    events();
});
