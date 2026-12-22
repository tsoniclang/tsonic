import assert from "node:assert/strict";
import { test } from "node:test";
import { Accepted, Rejected } from "../reader/client.mjs";
import { check, good, observe } from "../fixtures/consumer.ts";

function bits(source: string) {
    const result = check(source + good);
    assert.equal(result.kind(), Accepted, source);
    const { use, item } = observe(result.program());
    return (index: number, kind: string, high: number, low: number) => {
        const value = use(item(index));
        assert.equal(value.constant().kind(), kind);
        assert.equal(value.constant().high(), high);
        assert.equal(value.constant().low(), low);
    };
}

function fault(expression: string, kind: "Overflow" | "ConversionRange") {
    const result = check("const result=" + expression + ";" + good);
    assert.equal(result.kind(), Rejected, expression);
    assert.throws(() => result.program());
    assert.equal(result.diagnostics().count(), 1, expression);
    const issue = result.diagnostics().at(0);
    assert.equal(issue.code(), "CONST04", expression);
    assert.equal(issue.actual(), kind, expression);
}

test("changing signedness at 64 bits checks the represented value or wraps, never rounds", () => {
    const exact = bits(`const signed = checked(int64(uint64(9223372036854775807)));
const unsigned = checked(uint64(int64(9223372036854775807)));
const wrappedSigned = int64(uint64(9223372036854775808));
const wrappedUnsigned = uint64(int64(-1));`);
    exact(0, "Int64", 0x7fff_ffff, 0xffff_ffff);
    exact(1, "UInt64", 0x7fff_ffff, 0xffff_ffff);
    exact(2, "Int64", 0x8000_0000, 0);
    exact(3, "UInt64", 0xffff_ffff, 0xffff_ffff);
    fault("checked(int64(uint64(9223372036854775808)))", "Overflow");
    fault("checked(uint64(int64(-1)))", "Overflow");
});

test("checked left shift faults on a lost signed product, not on a negative input", () => {
    const exact = bits("const positive=checked(int8(63)<<1);const negative=checked(int8(-64)<<1);");
    exact(0, "Int8", 0, 126);
    exact(1, "Int8", 0, 128);
    fault("checked(int8(64)<<1)", "Overflow");
    fault("checked(int8(-65)<<1)", "Overflow");
});

test("floating conversion truncates before the destination range check, even in wrapping code", () => {
    const exact = bits(`function asUint8(value:float64):uint8 { return uint8(value); }
function asInt8(value:float64):int8 { return int8(value); }
const zero = asUint8(-0.875);
const minimum = asInt8(-128.99);
const ceiling = asUint8(255.999);
const maximum = asInt8(127.999);
const largestSigned = int64(9223372036854774784.0);
const largestUnsigned = uint64(18446744073709549568.0);`);
    exact(2, "UInt8", 0, 0);
    exact(3, "Int8", 0, 0x80);
    exact(4, "UInt8", 0, 0xff);
    exact(5, "Int8", 0, 0x7f);
    exact(6, "Int64", 0x7fff_ffff, 0xffff_fc00);
    exact(7, "UInt64", 0xffff_ffff, 0xffff_f800);
    for (const expression of ["int8(128.0)", "uint8(-1.0)", "uint8(256.0)",
        "int64(9223372036854775808.0)", "uint64(18446744073709551616.0)",
        "int8(0.0/0.0)", "uint8(1.0/0.0)", "int64(-1.0/0.0)"]) {
        fault(expression, "ConversionRange");
    }
});

test("only conversion of an established finite double may overflow to a binary32 infinity", () => {
    const exact = bits(`const above = float32(float64(3.5e38));
const below = float32(float64(-3.5e38));
const negative = float32(float64(-0.0));
const zero = float64(float32(-0.0));`);
    exact(0, "Float32", 0, 0x7f80_0000);
    exact(1, "Float32", 0, 0xff80_0000);
    exact(2, "Float32", 0, 0x8000_0000);
    exact(3, "Float64", 0x8000_0000, 0);
    const result = check("const above=float32(3.5e38);" + good);
    assert.equal(result.kind(), Rejected);
    assert.equal(result.diagnostics().at(0).code(), "NUM01");
});

test("floating remainder truncates its quotient, retains signed zero and observes IEEE exceptions", () => {
    const domains: [string, string, number, number, number][] = [
        ["float32", "Float32", 0x4040_0000, 0xc040_0000, 0x40a0_0000],
        ["float64", "Float64", 0x4008_0000, 0xc008_0000, 0x4014_0000]
    ];
    for (const [type, kind, positive, negative, finite] of domains) {
        const exact = bits(`function rem(left:${type},right:${type}):${type} { return left % right; }
const infinite:${type} = 1.0 / 0.0;
const truncated = rem(7, 4);
const signed = rem(-7, 4);
const negativeZero = rem(-8, 4);
const positiveZero = rem(8, 4);
const retained = rem(5, -infinite);`);
        for (const [index, word] of [positive, negative, 0x8000_0000, 0, finite].entries()) {
            exact(index + 2, kind, type === "float64" ? word : 0, type === "float32" ? word : 0);
        }
        const program = check(`function unordered(value:${type}): boolean {return value !== value;}
const infinite:${type} = 1.0 / 0.0;
const infiniteDividend = unordered(infinite % 4);
const zeroDivisor = unordered(${type}(1) % 0);
const bothZero = unordered(${type}(0) % 0);` + good);
        assert.equal(program.kind(), Accepted);
        const { use, item } = observe(program.program());
        for (const index of [2, 3, 4]) assert.equal(use(item(index)).constant().boolean(), true);
    }
});
