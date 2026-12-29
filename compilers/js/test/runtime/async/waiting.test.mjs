import assert from "node:assert/strict";
import { test } from "node:test";
import { examples, native } from "../../support/run-text.mjs";

const cases = await examples("concurrency/waiting/wait-and-close");

test("a sequence closes the regions around each of its suspensions", async () => {
    const api = await native(cases["sequence-regions-at-suspensions"], ["events", "leaves", "nested"]);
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
    // The finalizer leaves the loop, so the body goes on after it.
    advance(api.leaves(), [1, 2], 11, 1, 12, 2, 99);
    advance(api.nested(), []);
    advance(api.nested(), [1], 11, 1);
    advance(api.nested(), [1, 2], 12, 2, 11, 1);
    advance(api.nested(), [1, 2, 3], 12, 2, 11, 1);
    events();
});
