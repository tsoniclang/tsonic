import { domainFloat32, domainFloat64 } from "../../dist/model/type-kinds.js";
import { decodeSource } from "../../dist/platform/utf8.js";
import { leftValue } from "../../dist/platform/choice.js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { ModuleKey } from "../../dist/model/project.js";
import { Span } from "../../dist/model/span.js";
import { Literal, readLiteral } from "../../dist/types/literals.js";
import { encodeLiteral } from "../../dist/types/numbers.js";

function decimal(text: string) {
    const bytes = new TextEncoder().encode("Ω=" + text);
    const source = leftValue(decodeSource(bytes, bytes.length));
    const literal = new Literal(true);
    assert.equal(readLiteral(literal, source, new Span(new ModuleKey("test", "literal"), 2, text.length + 2)), true);
    return literal;
}

test("every exponent across both binary formats matches independently rounded powers of two", () => {
    const domains: ("Float32" | "Float64")[] = ["Float32", "Float64"];
    for (const domain of domains) {
        const bias = domain === "Float64" ? 1023 : 127;
        const fraction = domain === "Float64" ? 52 : 23;
        const minimum = 1 - bias - fraction;
        for (let exponent = minimum - 1; exponent <= bias + 1; exponent += 1) {
            const spelling = exponent < 0 ? 5n ** BigInt(-exponent) + "e" + exponent : 2n ** BigInt(exponent) + ".0";
            const literal = decimal(spelling);
            assert.ok(literal);
            const encoded = encodeLiteral(literal, false, domain === "Float32" ? domainFloat32 : domainFloat64);
            if (exponent > bias) {
                assert.equal(encoded, null);
                continue;
            }
            const expected = exponent < minimum ? 0n : exponent < 1 - bias
                ? 1n << BigInt(exponent - minimum) : BigInt(exponent + bias) << BigInt(fraction);
            assert.ok(encoded);
            assert.equal((BigInt(encoded.high) << 32n) | BigInt(encoded.low), expected, domain + " " + exponent);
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
            assert.equal(encoded === null ? null : BigInt(encoded.high) << 32n | BigInt(encoded.low), expected);
        }
    }
});
