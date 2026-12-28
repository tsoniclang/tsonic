import assert from "node:assert/strict";
import { test } from "node:test";
import { exactPowerWide, powerWide } from "../../dist/runtime/power.mjs";
import { round32, roundBFloat } from "../../dist/runtime/round.mjs";
import { readWide } from "../../dist/runtime/text.mjs";
import { load128, require128, store128 } from "../../dist/runtime/wide.mjs";

const first = -(1n << 127n);
const maximum = (1n << 128n) - 1n;

test("declared 128-bit host arguments require an in-range bigint", () => {
    for (const signed of [true, false]) {
        const low = signed ? first : 0n;
        const high = signed ? -first - 1n : maximum;
        for (const value of [low, 0n, 1n << 96n, high]) assert.equal(require128(value, signed), value);
        for (const value of [low - 1n, high + 1n]) assert.throws(() => require128(value, signed), RangeError);
        for (const value of [1, 2 ** 96, "1", null]) assert.throws(() => require128(value, signed), TypeError);
    }
});

test("a 39-digit parse checks the exact domain after removing leading zeroes", () => {
    assert.equal(readWide("+000" + maximum, 0n, maximum), maximum);
    assert.equal(readWide(String(maximum + 1n), 0n, maximum), null);
    assert.equal(readWide(String(first), first, -first - 1n), first);
    assert.equal(readWide(String(first - 1n), first, -first - 1n), null);
    assert.equal(readWide("1".repeat(40), 0n, maximum), null);
    assert.equal(readWide(String(1n << 64n), 0n, (1n << 64n) - 1n), null);
});

test("integer powers keep the domain width and the last exponent bit", () => {
    for (const width of [64, 128]) {
        for (const base of [0n, 1n, -1n, 3n, -5n, (1n << 65n) + 3n]) {
            for (const exponent of [0, 1, 2, 63, 64, 65, 127, 128, 129]) {
                const exact = base ** BigInt(exponent);
                assert.equal(powerWide(base, exponent, width), BigInt.asUintN(width, exact));
                const bounded = exactPowerWide(base, exponent, width);
                if (BigInt.asIntN(width, exact) === exact) assert.equal(bounded, exact);
                else assert.notEqual(BigInt.asIntN(width, bounded), bounded);
            }
        }
        assert.equal(powerWide(-1n, 0xffff_ffff, width), -1n & ((1n << BigInt(width)) - 1n));
        assert.equal(exactPowerWide(-1n, 0xffff_ffff, width), -1n);
    }
});

test("rounding from a bigint uses the residue and handles carry into infinity", () => {
    const base = 1n << 96n;
    assert.equal(round32(base + (1n << 72n)), 2 ** 96);
    assert.equal(round32(base + (1n << 72n) + 1n), 2 ** 96 + 2 ** 73);
    assert.equal(roundBFloat(base + (1n << 88n) + 1n), 2 ** 96 + 2 ** 89);
    assert.equal(round32(maximum), Infinity);
    assert.equal(roundBFloat(maximum), Infinity);
    assert.equal(roundBFloat(first), -(2 ** 127));
});

test("sixteen little-endian bytes at an odd offset stay inside the view", () => {
    const buffer = new ArrayBuffer(20);
    const bytes = new Uint8Array(buffer).fill(0xa5);
    const view = new DataView(buffer, 2, 17);
    const value = 0xffeeddccbbaa99887766554433221100n;
    store128(view, 1, false, value);
    assert.deepEqual([...bytes.slice(3, 19)], Array.from({ length: 16 }, (_, i) => i * 17));
    assert.equal(load128(view, 1, false), value);
    assert.equal(load128(view, 1, true), BigInt.asIntN(128, value));
    store128(view, 1, true, first);
    assert.equal(load128(view, 1, true), first);
    assert.equal(bytes[2], 0xa5);
    assert.equal(bytes[19], 0xa5);
    const before = bytes.slice();
    assert.throws(() => store128(view, 2, false, 1n), RangeError);
    assert.throws(() => load128(view, 2, true), RangeError);
    assert.throws(() => store128(view, 1, false, -1n), RangeError);
    assert.deepEqual(bytes, before);
});
