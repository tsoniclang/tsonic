import { findUnits } from "@platform/strings";
import type { uint32 } from "@platform/core";
import { binaryDigits, concat, integerDigits } from "../platform/format.js";
import type { FloatLiteral, IntegerLiteral } from "../tree/literal.js";
import { primaryStrength, unaryStrength } from "../tree/precedence.js";

const signBit: uint32 = 0x8000_0000;

export function integerStrength(value: IntegerLiteral): uint32 {
    return value.signed && value.high >= signBit ? unaryStrength : primaryStrength;
}

export function floatStrength(value: FloatLiteral): uint32 {
    return (value.single ? value.low : value.high) >= signBit ? unaryStrength : primaryStrength;
}

export function integerText(value: IntegerLiteral): string {
    return integerDigits(value.high, value.low, value.signed);
}

// The shortest digits that give the same number. Without a point or an exponent Mojo would read an integer.
export function floatText(value: FloatLiteral): string {
    const digits = binaryDigits(value.high, value.low, value.single);
    if (findUnits(digits, ".", 0) !== null || findUnits(digits, "e", 0) !== null) {
        return digits;
    }
    return concat(digits, ".0");
}
