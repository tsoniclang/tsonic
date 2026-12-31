import {
    arithmeticFails,
    Calculation,
    conversionFails,
    createFloatCodec,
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
    modeWrapping,
    NumericBits,
    type NumericDomain,
    NumericConversion,
    NumericOperation,
    opAdd,
    opBitAnd,
    opBitOr,
    opBitXor,
    opComplement,
    opDivide,
    opMultiply,
    opNegate,
    opPower,
    opRemainder,
    opShiftLeft,
    opShiftRight,
    opShiftRightUnsigned,
    opSubtract,
    packFloat,
    policy,
    shift,
} from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

const integers: [NumericDomain, number, boolean][] = [
    [domainInt8, 8, true],
    [domainUInt8, 8, false],
    [domainInt16, 16, true],
    [domainUInt16, 16, false],
    [domainInt32, 32, true],
    [domainUInt32, 32, false],
    [domainInt64, 64, true],
    [domainUInt64, 64, false],
];
const binary = [
    opAdd,
    opSubtract,
    opMultiply,
    opDivide,
    opRemainder,
    opShiftLeft,
    opShiftRight,
    opShiftRightUnsigned,
    opPower,
    opBitAnd,
    opBitOr,
    opBitXor,
];

function raw(input: bigint, width: number): NumericBits {
    const reduced = BigInt.asUintN(width, input);
    return new NumericBits(0, 0, Number(reduced >> 32n), Number(reduced & 0xffff_ffffn));
}

// Every number of 8 bits, and those near the limits of the others.
function samples(width: number, signed: boolean): bigint[] {
    if (width === 8) {
        return Array.from({ length: 256 }, (_, value) => BigInt(value));
    }
    const limit = 1n << BigInt(width - (signed ? 1 : 0)),
        least = signed ? -limit : 0n;
    return [least, least + 1n, -1n, 0n, 1n, 2n, 7n, limit - 2n, limit - 1n];
}

function fails(
    run: (calculation: Calculation) => NumericBits | import("../owners/client.mjs").IntegerOverflow | null,
): boolean {
    return run(new Calculation()) === null;
}

test("an operation can fail if some value of its unknown operands makes it fail", () => {
    for (const [domain, width, signed] of integers) {
        const values = samples(width, signed).map(value => raw(value, width));
        for (const operator of binary) {
            const operation = new NumericOperation(operator, domain, policy(operator, domain));
            const rights = operator.same(opPower)
                ? [0, 1, 2, 3, width, 300].map(count => raw(BigInt(count), 32))
                : shift(operator)
                  ? [0, 1, width - 1, width, 300].map(count => raw(BigInt(count), 32))
                  : values;
            let some = false;
            for (const right of rights) {
                const answer = arithmeticFails(operation, right);
                for (const left of values) {
                    const failed = fails(it => it.calculate(operation, left, right));
                    if (failed) {
                        some = true;
                    }
                    assert.equal(answer, failed, [width, signed, left.word3, right.word3].join(" "));
                }
            }
            assert.equal(arithmeticFails(operation, null), some);
        }
        for (const operator of [opNegate, opComplement]) {
            for (const value of values) {
                assert.equal(
                    fails(it =>
                        it.calculate(new NumericOperation(operator, domain, policy(operator, domain)), value, null),
                    ),
                    false,
                );
            }
        }
    }
});

test("floating numbers do not fail", () => {
    for (const domain of [domainFloat32, domainFloat64]) {
        for (const operator of [opAdd, opSubtract, opMultiply, opDivide, opRemainder, opPower]) {
            assert.equal(
                arithmeticFails(new NumericOperation(operator, domain, policy(operator, domain)), null),
                false,
            );
        }
    }
});

test("a conversion can fail if some number does not fit", () => {
    const codec = createFloatCodec();
    const floats = [0, -0.9, 0.9, 1, -1, 127, 128, 255.5, 256, 2 ** 31, 2 ** 63, 2 ** 64, -(2 ** 63), Infinity, NaN];
    for (const [to, width, signed] of integers) {
        for (const [from, single] of [
            [domainFloat32, true],
            [domainFloat64, false],
        ] as const) {
            assert.equal(conversionFails(new NumericConversion(from, to, modeWrapping), null), true);
            for (const number of floats) {
                const bits = packFloat(codec, number, single);
                assert.equal(
                    conversionFails(new NumericConversion(from, to, modeWrapping), bits),
                    fails(it => it.convert(bits, from, to)),
                    [number, width, signed].join(" "),
                );
            }
            assert.equal(conversionFails(new NumericConversion(to, from, modeWrapping), null), false);
        }
        for (const [from, other, minus] of integers) {
            const values = samples(other, minus).map(value => raw(value, other));
            const conversion = new NumericConversion(from, to, modeWrapping);
            assert.equal(conversionFails(conversion, null), false);
            for (const value of values) {
                assert.equal(conversionFails(conversion, value), false);
                assert.equal(
                    fails(it => it.convert(value, from, to)),
                    false,
                );
            }
        }
    }
});
