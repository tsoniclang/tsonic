import { TextIndex, Uint32Vector, decodeSource, isLeft, isUint32, leftValue, rightValue } from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

const maximum = 0xffff_ffff;
const encoder = new TextEncoder();

test("invalid seed numbers are rejected before an allocation, conversion or indexed read", () => {
    assert.equal(isUint32(0), true);
    assert.equal(isUint32(maximum), true);
    const vector = new Uint32Vector(2);
    vector.append(18);
    const source = leftValue(decodeSource(encoder.encode("a"), 1));
    for (const value of [-1, NaN, Infinity, 0.5, maximum + 1]) {
        assert.equal(isUint32(value), false);
        assert.throws(() => new Uint32Vector(value), RangeError);
        assert.throws(() => new TextIndex(value), RangeError);
        assert.throws(() => decodeSource(new Uint8Array(), value), RangeError);
        assert.throws(() => vector.extend(value), RangeError);
        assert.throws(() => vector.append(value), RangeError);
        assert.throws(() => vector.at(value), RangeError);
        assert.equal(source.scalarAt(value), null);
        assert.equal(source.matches(value, 1, "a"), false);
    }
    assert.equal(vector.count(), 1);
    assert.equal(vector.at(0), 18);
});

test("source decoding retains actual text, distinguishes malformed input and refuses an oversized input first", () => {
    const bytes = encoder.encode("\uFEFF\uFFFD\0");
    const source = leftValue(decodeSource(bytes, bytes.length));
    bytes.fill(0);
    assert.equal(source.matches(0, 3, "\uFEFF\uFFFD\0"), true);
    assert.equal(source.byteLength, 7);
    assert.equal(source.length, 3);
    assert.equal(isLeft(decodeSource(bytes, bytes.length)), true);
    assert.throws(() => rightValue(decodeSource(bytes, bytes.length)), /Expected right/);
    const oversized = decodeSource(encoder.encode("😃"), 3);
    assert.equal(isLeft(oversized), false);
    assert.equal(rightValue(oversized), true);
    assert.throws(() => leftValue(oversized), /Expected left/);
    for (const invalid of [[0x80], [0xc0, 0x80], [0xe2, 0x82], [0xed, 0xa0, 0x80], [0xf4, 0x90, 0x80, 0x80]]) {
        const input = Uint8Array.from(invalid);
        assert.equal(rightValue(decodeSource(input, 0)), true);
        assert.equal(rightValue(decodeSource(input, input.length)), false);
    }
});

test("a vector extends with zeros up to its limit and preserves ordinals across growth", () => {
    const empty = new Uint32Vector(0);
    empty.extend(0);
    assert.throws(() => empty.extend(1), RangeError);
    assert.throws(() => empty.append(0), RangeError);
    const vector = new Uint32Vector(65_537);
    vector.extend(3);
    assert.equal(vector.count(), 3);
    for (const row of [0, 1, 2]) assert.equal(vector.at(row), 0);
    assert.throws(() => vector.at(3), RangeError);
    vector.extend(2);
    assert.equal(vector.count(), 3);
    vector.clear();
    for (let row = 0; row < 65_537; row += 1) vector.append(maximum - row);
    vector.extend(65_537);
    assert.throws(() => vector.extend(65_538), RangeError);
    assert.throws(() => vector.append(0), RangeError);
    assert.throws(() => vector.at(65_537), RangeError);
    assert.equal(vector.count(), 65_537);
    for (const row of [0, 32_768, 65_536]) assert.equal(vector.at(row), maximum - row);
});

test("name lookup uses exact keys, with stable ordinal zero and repeat hits even when full", () => {
    const names = ["main", "Main", "é", "e\u0301", "constructor", "__proto__", "𐐀"];
    const index = new TextIndex(names.length);
    for (const [ordinal, name] of names.entries()) {
        assert.equal(index.lookup(name), null);
        assert.equal(index.intern(name), ordinal);
    }
    assert.equal(index.intern("another"), null);
    assert.equal(index.lookup("another"), null);
    for (const [ordinal, name] of names.entries()) {
        assert.equal(index.intern(name), ordinal);
        assert.equal(index.lookup(name), ordinal);
        assert.equal(index.key(ordinal), name);
    }
    assert.equal(index.count(), names.length);
    assert.throws(() => index.key(names.length), RangeError);
    assert.throws(() => index.key(-1), RangeError);
    assert.equal(new TextIndex(0).intern("main"), null);
});
