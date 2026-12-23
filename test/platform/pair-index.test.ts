import { PairIndex } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

test("distinct exact pairs survive bucket collisions, resizing and duplicate insertions", () => {
    const index = new PairIndex();
    assert.equal(index.lookup(0, 0), null);
    for (let value = 0; value < 20_000; value++) {
        assert.equal(index.insert(value, 0xffffffff - value, value), null);
        assert.equal(index.insert(0xffffffff - value, value, 0xffffffff - value), null);
    }
    assert.equal(index.insert(0xffffffff, 0xffffffff, 0xffffffff), null);
    for (let value = 0; value < 20_000; value++) {
        assert.equal(index.insert(value, 0xffffffff - value, 3), value);
        assert.equal(index.lookup(0xffffffff - value, value), 0xffffffff - value);
        assert.equal(index.lookup(value, value), null);
    }
    assert.equal(index.lookup(0xffffffff, 0xffffffff), 0xffffffff);
    assert.equal(index.count(), 40_001);
});
