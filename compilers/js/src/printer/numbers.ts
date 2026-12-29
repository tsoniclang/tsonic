import type { uint32 } from "@platform/core";
import { binaryDigits, integerDigits } from "../platform/format.js";
import type { FloatLiteral, IntegerLiteral, WideLiteral } from "../tree/literal.js";
import { primaryStrength, productStrength, unaryStrength } from "../tree/precedence.js";

const exponentDouble: uint32 = 0x7ff0_0000;
const exponentSingle: uint32 = 0x7f80_0000;
const signBit: uint32 = 0x8000_0000;

export function integerStrength(value: IntegerLiteral): uint32 {
    return value.negative && value.magnitude !== 0 ? unaryStrength : primaryStrength;
}

export function wideStrength(value: WideLiteral): uint32 {
    return value.signed && value.high >= signBit ? unaryStrength : primaryStrength;
}

export function floatStrength(value: FloatLiteral): uint32 {
    const top = value.single ? value.low : value.high;
    const exponent = value.single ? exponentSingle : exponentDouble;
    if ((top & exponent) === exponent) {
        return productStrength;
    }
    return top >= signBit ? unaryStrength : primaryStrength;
}

export function wideText(value: WideLiteral): string {
    return integerDigits(value.high, value.low, value.signed);
}

// Division gives NaN and the infinities without a global that a program could shadow.
export function floatText(value: FloatLiteral): string {
    const digits = binaryDigits(value.high, value.low, value.single);
    if (digits === "NaN") {
        return "0 / 0";
    }
    if (digits === "Infinity") {
        return "1 / 0";
    }
    if (digits === "-Infinity") {
        return "-1 / 0";
    }
    return digits;
}
