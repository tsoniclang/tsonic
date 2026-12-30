import {
    NumericOperation,
    modeWrapping,
    modeTarget,
    policy,
    Calculation,
    NumericBits,
    type NumericDomain,
    type NumericOperator,
    comparison,
    createFloatCodec,
    fitInteger,
    domainFloat32,
    domainFloat64,
    domainInt16,
    domainInt32,
    domainInt64,
    domainInt8,
    domainUInt16,
    domainUInt32,
    domainUInt64,
    domainUInt8,
    faultConversionRange,
    faultShiftRange,
    faultZeroDivisor,
    opAdd,
    opBitAnd,
    opBitOr,
    opBitXor,
    opComplement,
    opDivide,
    opGreater,
    opGreaterEqual,
    opLess,
    opLessEqual,
    opMultiply,
    opNegate,
    opPower,
    opRemainder,
    opShiftLeft,
    opShiftRight,
    opShiftRightUnsigned,
    opSubtract,
    packFloat,
    shift,
    unpackFloat,
} from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

function raw(input: bigint, width: number): NumericBits {
    const reduced = BigInt.asUintN(width, input);
    return new NumericBits(0, 0, Number(reduced >> 32n), Number(reduced & 0xffff_ffffn));
}

function value(calculation: Calculation, result: NumericBits | null) {
    const fault = calculation.takeFault();
    if (result === null) {
        assert.ok(fault);
        return fault;
    }
    assert.equal(fault, null);
    return (BigInt(result.word2) << 32n) | BigInt(result.word3);
}

test("static integer arguments must fit even where a conversion would wrap", () => {
    const negative = raw(-1n, 8);
    assert.equal(fitInteger(negative, domainInt8, domainUInt64), null);
    assert.deepEqual(fitInteger(negative, domainInt8, domainInt64), raw(-1n, 64));
    assert.equal(fitInteger(raw(1n << 63n, 64), domainUInt64, domainInt64), null);
    assert.deepEqual(fitInteger(raw(127n, 64), domainUInt64, domainInt8), raw(127n, 8));
    assert.equal(fitInteger(raw(128n, 64), domainUInt64, domainInt8), null);
});

test("ordinary integer overflow never becomes a language fault or a wrapped constant", () => {
    const calculation = new Calculation();
    for (const [operator, first, second] of [
        [opAdd, 127n, 1n],
        [opSubtract, -128n, 1n],
        [opMultiply, -128n, -1n],
        [opNegate, -128n, null],
        [opPower, 2n, 7n],
    ] as const) {
        const selected = policy(operator, domainInt8);
        assert.ok(selected.same(modeTarget));
        const operation = new NumericOperation(operator, domainInt8, selected);
        const result = calculation.calculate(operation, raw(first, 8), second === null ? null : raw(second, 32));
        assert.ok(result && "domain" in result);
        assert.equal(calculation.takeFault(), null);
    }
    const power = new NumericOperation(opPower, domainInt8, modeTarget);
    const last = calculation.calculate(power, raw(-2n, 8), raw(7n, 32));
    assert.ok(last && "word3" in last);
    assert.equal(last.word3, 128);
});

test("integer operations preserve fixed-width signedness and fault independently of host arithmetic", () => {
    const domains: [NumericDomain, number, boolean][] = [
        [domainInt8, 8, true],
        [domainUInt8, 8, false],
        [domainInt16, 16, true],
        [domainUInt16, 16, false],
        [domainInt32, 32, true],
        [domainUInt32, 32, false],
        [domainInt64, 64, true],
        [domainUInt64, 64, false],
    ];
    const calculation = new Calculation();
    for (const [domain, width, signed] of domains) {
        const limit = 1n << BigInt(width - (signed ? 1 : 0));
        const minimum = signed ? -limit : 0n;
        const maximum = limit - 1n;
        const samples = [minimum, minimum + 1n, 0n, 1n, maximum - 1n, maximum];
        if (signed) {
            samples.push(-1n, -17n, 5n);
        }
        const run = (operator: NumericOperator, first: bigint, second: bigint) => {
            const a = raw(first, width);
            const b = raw(second, shift(operator) || operator.same(opPower) ? 32 : width);
            if (comparison(operator)) {
                return calculation.compare(operator, domain, a, b);
            }
            const unary = operator.same(opNegate) || operator.same(opComplement);
            const selected = policy(operator, domain);
            const operation = new NumericOperation(
                operator,
                domain,
                selected.same(modeTarget) ? modeWrapping : selected,
            );
            const result = calculation.calculate(operation, a, unary ? null : b);
            assert.ok(result === null || "word3" in result);
            return value(calculation, result);
        };
        for (const left of samples) {
            assert.equal(run(opNegate, left, 0n), BigInt.asUintN(width, -left));
            assert.equal(run(opComplement, left, 0n), BigInt.asUintN(width, ~left));
            assert.deepEqual(run(opShiftLeft, left, BigInt(width)), faultShiftRange);
            assert.deepEqual(run(opShiftRight, left, 0xffff_ffffn), faultShiftRange);
            assert.equal(run(opShiftRight, left, 1n), BigInt.asUintN(width, left >> 1n));
            assert.equal(run(opShiftLeft, left, 1n), BigInt.asUintN(width, left * 2n));
            for (const count of [0, 1, width - 1]) {
                assert.equal(
                    run(opShiftRightUnsigned, left, BigInt(count)),
                    BigInt.asUintN(width, left) >> BigInt(count),
                );
            }
            assert.deepEqual(run(opShiftRightUnsigned, left, BigInt(width)), faultShiftRange);
            for (const exponent of [0, 1, 2, 3, width - 1, width, 65]) {
                const exact = left ** BigInt(exponent),
                    wrapped = BigInt.asUintN(width, exact);
                assert.equal(run(opPower, left, BigInt(exponent)), wrapped);
            }
            for (const right of samples) {
                const operations: [NumericOperator, bigint][] = [
                    [opAdd, left + right],
                    [opSubtract, left - right],
                    [opMultiply, left * right],
                    [opBitAnd, left & right],
                    [opBitOr, left | right],
                    [opBitXor, left ^ right],
                ];
                if (right === 0n) {
                    assert.deepEqual(run(opDivide, left, right), faultZeroDivisor);
                    assert.deepEqual(run(opRemainder, left, right), faultZeroDivisor);
                } else {
                    operations.push([opDivide, left / right], [opRemainder, left % right]);
                }
                for (const [operator, exact] of operations) {
                    const wrapped = BigInt.asUintN(width, exact);
                    assert.equal(run(operator, left, right), wrapped);
                }
                assert.equal(run(opLess, left, right), left < right);
                assert.equal(run(opLessEqual, left, right), left <= right);
                assert.equal(run(opGreater, left, right), left > right);
                assert.equal(run(opGreaterEqual, left, right), left >= right);
            }
        }
    }
});

test("conversions round the exact source once, narrowing faults only where requested", () => {
    const codec = createFloatCodec();
    const calculation = new Calculation();
    const witness = raw(9223372586610589697n, 64);
    const direct = calculation.convert(witness, domainUInt64, domainFloat32);
    const halfway = calculation.convert(witness, domainUInt64, domainFloat64);
    assert.equal(value(calculation, direct), 0x5f000001n);
    assert.ok(halfway);
    assert.deepEqual(value(calculation, calculation.convert(halfway, domainFloat64, domainFloat32)), 0x5f000000n);
    assert.deepEqual(value(calculation, calculation.convert(witness, domainUInt64, domainInt64)), 9223372586610589697n);
    assert.deepEqual(
        value(calculation, calculation.convert(raw(-1n, 8), domainInt8, domainInt64)),
        0xffff_ffff_ffff_ffffn,
    );
    assert.deepEqual(
        value(calculation, calculation.convert(raw(-1n, 8), domainInt8, domainUInt64)),
        0xffff_ffff_ffff_ffffn,
    );
    const narrow = (input: number) =>
        value(calculation, calculation.convert(packFloat(codec, input, false), domainFloat64, domainInt8));
    assert.equal(narrow(127.9), 127n);
    assert.equal(narrow(-128.9), 128n);
    for (const outside of [128, -129, Infinity, -Infinity, NaN]) {
        assert.deepEqual(narrow(outside), faultConversionRange);
    }
});

test("floating operations round at each source operation and preserve unordered comparisons and signed zero", () => {
    const codec = createFloatCodec();
    const calculation = new Calculation();
    const domains: NumericDomain[] = [domainFloat32, domainFloat64];
    for (const domain of domains) {
        const single = domain === domainFloat32;
        const pack = (input: number) => packFloat(codec, input, single);
        const run = (operator: NumericOperator, first: number, second: number) => {
            const a = pack(first);
            const b = pack(second);
            if (comparison(operator)) {
                return calculation.compare(operator, domain, a, b);
            }
            const result = calculation.calculate(
                new NumericOperation(operator, domain, policy(operator, domain)),
                a,
                operator.same(opNegate) ? null : b,
            );
            assert.ok(result && "word3" in result);
            assert.equal(calculation.takeFault(), null);
            return unpackFloat(codec, result, single);
        };
        const sum = run(opAdd, 16777216, 1);
        assert.ok(typeof sum === "number");
        assert.equal(run(opSubtract, sum, 16777216), single ? 0 : 1);
        assert.equal(run(opRemainder, -7, 4), -3);
        assert.equal(run(opRemainder, -8, 4), -0);
        assert.equal(run(opDivide, 1, -0), -Infinity);
        assert.equal(run(opMultiply, Infinity, 0), NaN);
        assert.equal(run(opNegate, 0, 0), -0);
        assert.equal(run(opLessEqual, NaN, Infinity), false);
        assert.equal(run(opGreaterEqual, Infinity, NaN), false);
        assert.equal(calculation.equal(pack(-0), pack(0), domain), true);
        assert.equal(calculation.equal(pack(NaN), pack(NaN), domain), false);
    }
});
