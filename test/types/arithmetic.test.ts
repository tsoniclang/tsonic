import assert from "node:assert/strict";
import { test } from "node:test";
import type { NumericKind } from "../../dist/model/core.js";
import { type NumericOperator, policy } from "../../dist/model/operators.js";
import { FloatCodec } from "../../dist/platform/ieee.js";
import { Wide } from "../../dist/platform/wide.js";
import { calculate, convert, equalNumbers } from "../../dist/types/arithmetic.js";
import { NumericBits } from "../../dist/types/numbers.js";

function raw(value: bigint, width: number): NumericBits {
    const reduced = BigInt.asUintN(width, value);
    return new NumericBits(Wide.words(Number(reduced >> 32n), Number(reduced & 0xffff_ffffn)));
}

function value(result: ReturnType<typeof calculate>) {
    if (typeof result === "boolean" || typeof result === "string") return result;
    return (BigInt(result.high) << 32n) | BigInt(result.low);
}

test("integer operations preserve fixed-width signedness and fault independently of host arithmetic", () => {
    const domains: [NumericKind, number, boolean][] = [
        ["Int8", 8, true], ["UInt8", 8, false], ["Int16", 16, true], ["UInt16", 16, false],
        ["Int32", 32, true], ["UInt32", 32, false], ["Int64", 64, true], ["UInt64", 64, false],
    ];
    const codec = new FloatCodec();
    for (const [domain, width, signed] of domains) {
        const limit = 1n << BigInt(width - (signed ? 1 : 0));
        const minimum = signed ? -limit : 0n;
        const maximum = limit - 1n;
        const samples = [minimum, minimum + 1n, 0n, 1n, maximum - 1n, maximum];
        if (signed) samples.push(-1n, -17n, 5n);
        const run = (operator: NumericOperator, first: bigint, second: bigint, checked = false) =>
            value(calculate(operator, domain, policy(operator, domain, checked), raw(first, width),
                raw(second, operator === "ShiftLeft" || operator === "ShiftRight" ? 32 : width), codec));
        for (const left of samples) {
            assert.equal(run("Negate", left, 0n), BigInt.asUintN(width, -left));
            assert.equal(run("Complement", left, 0n), BigInt.asUintN(width, ~left));
            assert.equal(run("ShiftLeft", left, BigInt(width)), "ShiftRange");
            assert.equal(run("ShiftRight", left, 0xffff_ffffn), "ShiftRange");
            assert.equal(run("ShiftRight", left, 1n), BigInt.asUintN(width, left >> 1n));
            assert.equal(run("ShiftLeft", left, 1n, true), left * 2n < minimum || left * 2n > maximum
                ? "Overflow" : BigInt.asUintN(width, left * 2n));
            for (const right of samples) {
                const operations: [NumericOperator, bigint][] = [
                    ["Add", left + right], ["Subtract", left - right], ["Multiply", left * right],
                    ["BitAnd", left & right], ["BitOr", left | right], ["BitXor", left ^ right],
                ];
                if (right === 0n) {
                    assert.equal(run("Divide", left, right), "ZeroDivisor");
                    assert.equal(run("Remainder", left, right, true), "ZeroDivisor");
                } else {
                    operations.push(["Divide", left / right], ["Remainder", left % right]);
                }
                for (const [operator, exact] of operations) {
                    const wrapped = BigInt.asUintN(width, exact);
                    assert.equal(run(operator, left, right), wrapped);
                    assert.equal(run(operator, left, right, true), exact < minimum || exact > maximum ? "Overflow" : wrapped);
                }
                assert.equal(run("Less", left, right), left < right);
                assert.equal(run("LessEqual", left, right), left <= right);
                assert.equal(run("Greater", left, right), left > right);
                assert.equal(run("GreaterEqual", left, right), left >= right);
            }
        }
    }
});

test("conversions round the exact source once, narrowing faults only where requested", () => {
    const codec = new FloatCodec();
    const witness = raw(9223372586610589697n, 64);
    const direct = convert(witness, "UInt64", "Float32", "IEEE", codec);
    const halfway = convert(witness, "UInt64", "Float64", "IEEE", codec);
    assert.equal(value(direct), 0x5f000001n);
    assert.ok(typeof halfway !== "string");
    assert.equal(value(convert(halfway, "Float64", "Float32", "IEEE", codec)), 0x5f000000n);
    assert.equal(value(convert(witness, "UInt64", "Int64", "Checked", codec)), "Overflow");
    assert.equal(value(convert(witness, "UInt64", "Int64", "Wrapping", codec)), 9223372586610589697n);
    assert.equal(value(convert(raw(-1n, 8), "Int8", "Int64", "Checked", codec)), 0xffff_ffff_ffff_ffffn);
    assert.equal(value(convert(raw(-1n, 8), "Int8", "UInt64", "Checked", codec)), "Overflow");
    const narrow = (input: number) => value(convert(new NumericBits(codec.pack(input, false)), "Float64", "Int8", "IEEE", codec));
    assert.equal(narrow(127.9), 127n);
    assert.equal(narrow(-128.9), 128n);
    for (const outside of [128, -129, Infinity, -Infinity, NaN]) assert.equal(narrow(outside), "ConversionRange");
});

test("floating operations round at each source operation and preserve unordered comparisons and signed zero", () => {
    const codec = new FloatCodec();
    const domains: NumericKind[] = ["Float32", "Float64"];
    for (const domain of domains) {
        const single = domain === "Float32";
        const pack = (input: number) => new NumericBits(codec.pack(input, single));
        const run = (operator: NumericOperator, first: number, second: number) => {
            const result = calculate(operator, domain, "IEEE", pack(first), pack(second), codec);
            assert.notEqual(typeof result, "string");
            if (typeof result === "boolean" || typeof result === "string") return result;
            return codec.unpack(result.high, result.low, single);
        };
        const sum = run("Add", 16777216, 1);
        assert.ok(typeof sum === "number");
        assert.equal(run("Subtract", sum, 16777216), single ? 0 : 1);
        assert.equal(run("Remainder", -7, 4), -3);
        assert.equal(run("Remainder", -8, 4), -0);
        assert.equal(run("Divide", 1, -0), -Infinity);
        assert.equal(run("Multiply", Infinity, 0), NaN);
        assert.equal(run("Negate", 0, 0), -0);
        assert.equal(run("LessEqual", NaN, Infinity), false);
        assert.equal(run("GreaterEqual", Infinity, NaN), false);
        assert.equal(equalNumbers(pack(-0), pack(0), domain, codec), true);
        assert.equal(equalNumbers(pack(NaN), pack(NaN), domain, codec), false);
    }
});
