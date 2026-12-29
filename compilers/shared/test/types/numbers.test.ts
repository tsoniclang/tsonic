import {
    Literal,
    decodeSource,
    domainFloat16,
    domainBFloat16,
    domainFloat32,
    domainFloat64,
    encodeLiteral,
    leftValue,
    readLiteral,
} from "../owners/client.mjs";
import assert from "node:assert/strict";
import { test } from "node:test";

function decimal(text: string) {
    const bytes = new TextEncoder().encode("Ω=" + text);
    const source = leftValue(decodeSource(bytes, bytes.length));
    const literal = new Literal(true);
    assert.equal(readLiteral(literal, source, 2, text.length + 2), true);
    return literal;
}

test("every exponent across all four binary formats matches independently rounded powers of two", () => {
    const domains = [
        [domainFloat16, 15, 10],
        [domainBFloat16, 127, 7],
        [domainFloat32, 127, 23],
        [domainFloat64, 1023, 52],
    ] as const;
    for (const [domain, bias, fraction] of domains) {
        const minimum = 1 - bias - fraction;
        for (let exponent = minimum - 1; exponent <= bias + 1; exponent += 1) {
            const spelling = exponent < 0 ? 5n ** BigInt(-exponent) + "e" + exponent : 2n ** BigInt(exponent) + ".0";
            const literal = decimal(spelling);
            assert.ok(literal);
            const encoded = encodeLiteral(literal, false, domain);
            if (exponent > bias) {
                assert.equal(encoded, null);
                continue;
            }
            const expected =
                exponent < minimum
                    ? 0n
                    : exponent < 1 - bias
                      ? 1n << BigInt(exponent - minimum)
                      : BigInt(exponent + bias) << BigInt(fraction);
            assert.ok(encoded);
            assert.equal(
                (BigInt(encoded.word2) << 32n) | BigInt(encoded.word3),
                expected,
                "fraction " + fraction + " exponent " + exponent,
            );
        }
    }
});

test("binary halfway points crossing binades, subnormal carry and finite overflow round to the even side", () => {
    const pairs: [bigint, number, bigint | null][] = [
        [(2n ** 53n - 1n) * 5n ** 1075n, 1075, 0x0010_0000_0000_0000n],
        [(2n ** 54n - 1n) * 5n ** 53n, 53, 0x4000_0000_0000_0000n],
        [(2n ** 54n - 1n) * 2n ** 970n, 0, null],
    ];
    for (const [coefficient, places, upper] of pairs) {
        for (const adjustment of [-1n, 0n, 1n]) {
            const value = decimal((coefficient + adjustment).toString() + "e-" + places);
            assert.ok(value);
            const encoded = encodeLiteral(value, false, domainFloat64);
            const expected = adjustment < 0n ? (upper ?? 0x7ff0_0000_0000_0000n) - 1n : upper;
            assert.equal(encoded === null ? null : (BigInt(encoded.word2) << 32n) | BigInt(encoded.word3), expected);
        }
    }
});
