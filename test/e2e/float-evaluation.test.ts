import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function accepted(text: string) {
    const result = check(text + good);
    assert.equal(result.kind(), Accepted, text);
    return result.program();
}

function floatBits(text: string) {
    const { use, item } = observe(accepted(text));
    return (index: number) => {
        const value = use(item(index));
        assert.equal(value.constant().kind(), "Float32");
        assert.equal(value.constant().high(), 0);
        return value.constant().low();
    };
}

test("float32 evaluation preserves subnormals, ties to even and signed zero through selected calls", () => {
    const text = `function halve(value: float32): float32 { return value / float32(2.0); }
function add(left: float32, right: float32): float32 { return left + right; }
function negate(value: float32): float32 { return -value; }
const subnormal: float32 = halve(float32(1.1754943508222875e-38));
const lowerTie: float32 = add(float32(1.0), float32(5.960464477539063e-8));
const upperTie: float32 = add(float32(1.0000001192092896), float32(5.960464477539063e-8));
const signed: float32 = negate(float32(0.0));`;
    const bits = floatBits(text);
    assert.equal(bits(3), 0x0040_0000);
    assert.equal(bits(4), 0x3f80_0000);
    assert.equal(bits(5), 0x3f80_0002);
    assert.equal(bits(6), 0x8000_0000);
});

test("integer to float32 rounds once from the exact uint64 witness, unlike float64 detour", () => {
    const text = `function direct(value: uint64): float32 { return float32(value); }
function viaDouble(value: uint64): float32 { return float32(float64(value)); }
const exact: float32 = direct(9_223_372_586_610_589_697);
const detour: float32 = viaDouble(9_223_372_586_610_589_697);`;
    const bits = floatBits(text);
    assert.equal(bits(2), 0x5f00_0001);
    assert.equal(bits(3), 0x5f00_0000);
});

test("reached NaN and comparisons keep float32 IEEE results through selected source calls", () => {
    const text = `function divide(left: float32, right: float32): float32 { return left / right; }
function less(left: float32, right: float32): boolean { return left < right; }
function equal(left: float32, right: float32): boolean { return left === right; }
function negate(value: float32): float32 { return -value; }
const notNumber: float32 = divide(float32(0.0), float32(0.0));
const below: boolean = less(divide(float32(0.0), float32(0.0)), float32(1.0));
const same: boolean = equal(divide(float32(0.0), float32(0.0)), divide(float32(0.0), float32(0.0)));
const zeroPair: boolean = equal(float32(0.0), negate(float32(0.0)));`;
    const { use, item } = observe(accepted(text));
    const notNumber = use(item(4));
    assert.equal(notNumber.constant().kind(), "Float32");
    assert.equal(notNumber.constant().high(), 0);
    const bits = notNumber.constant().low();
    assert.equal(bits & 0x7f80_0000, 0x7f80_0000);
    assert.notEqual(bits & 0x007f_ffff, 0);
    assert.equal(use(item(5)).constant().boolean(), false);
    assert.equal(use(item(6)).constant().boolean(), false);
    assert.equal(use(item(7)).constant().boolean(), true);
});
