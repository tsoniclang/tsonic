import assert from "node:assert/strict";
import { test } from "node:test";
import { attach, attached, inspect, present, protect } from "../../dist/platform/private.js";

test("only the original receiver can project its slot and neither can be attached twice", () => {
    const slot = protect("Counter", 0);
    const other = protect("Counter", 42);
    const owner = { slot };
    assert.equal(attach(owner, slot), true);
    assert.equal(inspect(owner, slot, "Counter"), 0);
    assert.equal(present(owner, "Counter"), true);
    assert.equal(present(owner, "Other"), false);
    assert.equal(attach(owner, slot), false);
    assert.equal(attach(owner, other), false);
    assert.equal(attach({}, slot), false);
    assert.equal(attach({}, other), true);
    assert.throws(() => inspect(owner, other, "Counter"), RangeError);
    assert.throws(() => inspect(owner, slot, "Other"), RangeError);
    assert.deepEqual(Reflect.ownKeys(owner), ["slot"]);
    assert.deepEqual(Reflect.ownKeys(slot), []);
    for (const clone of [{...owner}, new Proxy(owner, {}), Object.create(owner)]) {
        assert.equal(attached(clone, slot), false);
        assert.equal(present(clone, "Counter"), false);
        assert.throws(() => inspect(clone, slot, "Counter"), RangeError);
    }
});
