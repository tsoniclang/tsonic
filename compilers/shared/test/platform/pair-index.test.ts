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

test("removing a suffix restores every surviving key and reuses positions", () => {
    const index = new PairIndex();
    for (const limit of [8, 9, 17, 257]) {
        for (let i = 0; i < limit; i++) {
            assert.equal(index.insert(7, i, i + 30), null);
        }
        for (let end = limit; end > 0; end--) {
            assert.equal(index.count(), end);
            const row = end - 1;
            assert.deepEqual([index.leftAt(row), index.rightAt(row), index.valueAt(row)], [7, row, row + 30]);
            index.pop();
            assert.equal(index.lookup(7, row), null);
            if (row > 0) {
                assert.equal(index.lookup(7, row - 1), row + 29);
            }
        }
        assert.equal(index.count(), 0);
    }
});
