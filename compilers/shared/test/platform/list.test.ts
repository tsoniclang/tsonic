// @ts-expect-error The built provider is JavaScript without a declaration.
import * as platform from "../../dist/compiler/platform.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

const { appendRow, createList, editRow, exchangeRow, popRow, replaceRow, rowAt, swapRows } = platform;
const outside = [-1, 0.5, 3, NaN, 0xffffffff];

test("a list refuses every index outside of it and every missing row, and stays as it was", () => {
    const owner = { rows: createList() };
    for (const row of [1, null, 0]) {
        appendRow(owner, "rows", row);
    }
    for (const index of outside) {
        assert.throws(() => rowAt(owner.rows, index), RangeError);
        assert.throws(() => editRow(owner, "rows", index, []), RangeError);
        assert.throws(() => exchangeRow(owner, "rows", index, 5), RangeError);
        assert.throws(() => replaceRow(owner, "rows", index, 5), RangeError);
        assert.throws(() => swapRows(owner, "rows", 0, index), RangeError);
        assert.throws(() => swapRows(owner, "rows", index, 0), RangeError);
    }
    assert.throws(() => appendRow(owner, "rows", undefined), RangeError);
    assert.throws(() => exchangeRow(owner, "rows", 0, undefined), RangeError);
    assert.throws(() => replaceRow(owner, "rows", 0, undefined), RangeError);
    assert.deepEqual(owner.rows, [1, null, 0]);
    assert.equal(rowAt(owner.rows, 1), null);
    assert.equal(rowAt(owner.rows, 2), 0);
});

test("an empty list has no last row", () => {
    assert.throws(() => popRow({ rows: createList() }, "rows"), RangeError);
});
