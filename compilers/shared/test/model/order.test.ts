import { ModuleKey, OrderedPositions, Uint32Vector } from "../owners/client.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

test("empty ordering never compares", () => {
    let comparisons = 0;
    const result = new OrderedPositions(0, (first, second) => {
        comparisons += 1;
        return first - second;
    });
    assert.equal(result.count(), 0);
    assert.equal(comparisons, 0);
});

test("singleton ordering never compares", () => {
    let comparisons = 0;
    const result = new OrderedPositions(1, (first, second) => {
        comparisons += 1;
        return first - second;
    });
    assert.equal(result.count(), 1);
    assert.equal(result.at(0), 0);
    assert.equal(comparisons, 0);
});

test("seven keys combine package and module with stable equal keys", () => {
    const keys = [
        new ModuleKey("b", "two", 0),
        new ModuleKey("a", "two", 0),
        new ModuleKey("a", "one", 0),
        new ModuleKey("b", "one", 0),
        new ModuleKey("a", "one", 0),
        new ModuleKey("b", "two", 0),
        new ModuleKey("a", "zero", 0),
    ];
    const snapshot = keys.slice();
    const result = new OrderedPositions(keys.length, (first, second) => {
        const left = keys[first];
        const right = keys[second];
        if (left === undefined || right === undefined) {
            throw new RangeError("Out of range key");
        }
        return left.compare(right);
    });
    const expected = [2, 4, 1, 6, 3, 0, 5];
    assert.equal(result.count(), expected.length);
    for (let ordinal = 0; ordinal < expected.length; ordinal += 1) {
        assert.equal(result.at(ordinal), expected[ordinal]);
    }
    for (const [position, key] of snapshot.entries()) {
        assert.equal(keys[position], key);
    }
});

test("reverse ordering around powers of two uses independent descending order", () => {
    const widths = [3, 4, 5, 7, 8, 9, 15, 16, 17, 31, 32, 33, 4095, 4096, 4097];
    for (const width of widths) {
        let comparisons = 0;
        const result = new OrderedPositions(width, (first, second) => {
            if (first >= width || second >= width) {
                throw new RangeError("Out of range comparison");
            }
            comparisons += 1;
            return second - first;
        });
        assert.equal(result.count(), width);
        for (let ordinal = 0; ordinal < width; ordinal += 1) {
            assert.equal(result.at(ordinal), width - 1 - ordinal);
        }
        assert.ok(comparisons <= width * 20);
    }
});

test("cleared vector rejects first row then refills to maximum", () => {
    const vector = new Uint32Vector(4);
    vector.append(11);
    vector.append(22);
    vector.append(33);
    vector.append(44);
    vector.clear();
    assert.equal(vector.count(), 0);
    assert.throws(() => vector.at(0), RangeError);
    vector.append(5);
    vector.append(6);
    vector.append(7);
    vector.append(8);
    assert.equal(vector.count(), 4);
    assert.equal(vector.at(0), 5);
    assert.equal(vector.at(1), 6);
    assert.equal(vector.at(2), 7);
    assert.equal(vector.at(3), 8);
});
