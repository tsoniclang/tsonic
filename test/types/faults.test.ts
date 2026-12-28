import {
    arithmeticFails, Calculation, conversionFails, createFloatCodec, domainFloat32, domainFloat64, domainInt16, domainInt32, domainInt64,
    domainInt8, domainUInt16, domainUInt32, domainUInt64, domainUInt8, modeChecked, modeWrapping, NumericBits, type NumericDomain,
    NumericConversion, NumericOperation, opAdd, opBitAnd, opBitOr, opBitXor, opComplement, opDivide, opMultiply, opNegate, opPower,
    opRemainder, opShiftLeft, opShiftRight, opShiftRightUnsigned, opSubtract, packFloat, policy, shift, unaryFails,
} from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

const integers: [NumericDomain, number, boolean][] = [
    [domainInt8, 8, true], [domainUInt8, 8, false], [domainInt16, 16, true], [domainUInt16, 16, false],
    [domainInt32, 32, true], [domainUInt32, 32, false], [domainInt64, 64, true], [domainUInt64, 64, false],
];
const binary = [opAdd, opSubtract, opMultiply, opDivide, opRemainder, opShiftLeft, opShiftRight, opShiftRightUnsigned, opPower, opBitAnd, opBitOr, opBitXor];

function raw(input: bigint, width: number): NumericBits {
    const reduced = BigInt.asUintN(width, input);
    return new NumericBits(0, 0, Number(reduced >> 32n), Number(reduced & 0xffff_ffffn));
}

// Every number of 8 bits, and those near the limits of the others.
function samples(width: number, signed: boolean): bigint[] {
    if (width === 8) return Array.from({ length: 256 }, (_, value) => BigInt(value));
    const limit = 1n << BigInt(width - (signed ? 1 : 0)), least = signed ? -limit : 0n;
    return [least, least + 1n, -1n, 0n, 1n, 2n, 7n, limit - 2n, limit - 1n];
}

function fails(run: (calculation: Calculation) => NumericBits | null): boolean { return run(new Calculation()) === null; }

test("an operation can fail if some value of its unknown operands makes it fail", () => {
    for (const [domain, width, signed] of integers) {
        const values = samples(width, signed).map(value => raw(value, width));
        for (const checked of [false, true]) {
            for (const operator of binary) {
                const operation = new NumericOperation(operator, domain, policy(operator, domain, checked));
                const real = (left: NumericBits, right: NumericBits) => fails(it => it.calculate(operator, domain, policy(operator, domain, checked), left, right));
                const rights = operator.same(opPower) ? [0, 1, 2, 3, width, 300].map(count => new NumericBits(0, 0, 0, count)) : shift(operator) ? [0, 1, width - 1, width, 300].map(count => new NumericBits(0, 0, 0, count)) : values;
                const anyRight = new Set<NumericBits>();
                let some = false;
                for (const right of rights) {
                    const failing = values.filter(left => real(left, right));
                    if (failing.length !== 0) some = true;
                    const answer = arithmeticFails(operation, null, right), where = [width, signed, checked, right.word3].join(" ");
                    // For a sum of nothing the answer can be more careful than the truth.
                    const exact = [opDivide, opRemainder, opShiftLeft, opShiftRight, opShiftRightUnsigned, opPower].some(other => other.same(operator));
                    assert.ok(exact ? answer === (failing.length !== 0) : answer || failing.length === 0, where);
                    for (const left of failing) anyRight.add(left);
                    if (width !== 8 || right.word3 % 16 < 3) for (const left of values) assert.equal(arithmeticFails(operation, left, right), failing.includes(left), where);
                }
                assert.equal(arithmeticFails(operation, null, null), some);
                for (const left of anyRight) assert.equal(arithmeticFails(operation, left, null), true);
            }
            for (const operator of [opNegate, opComplement]) {
                const mode = policy(operator, domain, checked), operation = new NumericOperation(operator, domain, mode);
                const failing = values.filter(value => fails(it => it.calculate(operator, domain, mode, value, null)));
                assert.equal(unaryFails(operation, null), failing.length !== 0);
                for (const value of values) assert.equal(unaryFails(operation, value), failing.includes(value));
            }
        }
    }
});

test("floating numbers do not fail", () => {
    for (const domain of [domainFloat32, domainFloat64]) {
        for (const operator of [opAdd, opSubtract, opMultiply, opDivide, opRemainder, opPower]) {
            assert.equal(arithmeticFails(new NumericOperation(operator, domain, policy(operator, domain, true)), null, null), false);
        }
    }
});

test("a conversion can fail if some number does not fit", () => {
    const codec = createFloatCodec();
    const floats = [0, -0.9, 0.9, 1, -1, 127, 128, 255.5, 256, 2 ** 31, 2 ** 63, 2 ** 64, -(2 ** 63), Infinity, NaN];
    for (const [to, width, signed] of integers) {
        for (const [from, single] of [[domainFloat32, true], [domainFloat64, false]] as const) {
            assert.equal(conversionFails(new NumericConversion(from, to, modeWrapping), null), true);
            for (const number of floats) {
                const bits = packFloat(codec, number, single);
                assert.equal(conversionFails(new NumericConversion(from, to, modeWrapping), bits), fails(it => it.convert(bits, from, to, modeWrapping)), [number, width, signed].join(" "));
            }
            for (const mode of [modeChecked, modeWrapping]) assert.equal(conversionFails(new NumericConversion(to, from, mode), null), false);
        }
        for (const [from, other, minus] of integers) {
            const values = samples(other, minus).map(value => raw(value, other));
            for (const mode of [modeChecked, modeWrapping]) {
                const failing = values.filter(value => fails(it => it.convert(value, from, to, mode)));
                assert.equal(conversionFails(new NumericConversion(from, to, mode), null), failing.length !== 0, [other, minus, width, signed].join(" "));
                for (const value of values) assert.equal(conversionFails(new NumericConversion(from, to, mode), value), failing.includes(value));
            }
        }
    }
});
