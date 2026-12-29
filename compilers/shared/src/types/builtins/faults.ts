import type { NumericDomain } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import type { uint32 } from "../../platform/core.js";
import { Calculation } from "../domains/arithmetic.js";
import { floating } from "../domains/domains.js";
import { signedInteger, widthOf } from "../domains/numbers.js";
import {
    arithmeticFault,
    faultShiftRange,
    type NumericConversion,
    type NumericOperation,
} from "../domains/operators.js";

// Whether an operation on numbers can fail. An operand that is not known is null, and can be any number of its domain.

function zero(bits: NumericBits): boolean {
    return (bits.word0 | bits.word1 | bits.word2 | bits.word3) === 0;
}

// The least number of a signed domain has no positive counterpart.
export function isMinimum(domain: NumericDomain, bits: NumericBits): boolean {
    if (!signedInteger(domain)) {
        return false;
    }
    const width = widthOf(domain);
    const sign: uint32 = 0x8000_0000;
    if (width === 128) {
        return bits.word0 === sign && (bits.word1 | bits.word2 | bits.word3) === 0;
    }
    if (width > 32) {
        return bits.word3 === 0 && bits.word2 === sign;
    }
    return bits.word3 === sign >> (32 - width);
}

export function shiftWidth(operation: NumericOperation): uint32 | null {
    const fault = arithmeticFault(operation.operator, operation.domain);
    return fault !== null && fault.label === faultShiftRange.label ? widthOf(operation.domain) : null;
}

// Only the divisor or shift count can make an integer operation fail.
export function arithmeticFails(operation: NumericOperation, right: NumericBits | null): boolean {
    const fault = arithmeticFault(operation.operator, operation.domain);
    if (fault === null) {
        return false;
    }
    if (right === null) {
        return true;
    }
    return fault.label === faultShiftRange.label ? right.word3 >= widthOf(operation.domain) : zero(right);
}

export function conversionFails(conversion: NumericConversion, operand: NumericBits | null): boolean {
    const from = conversion.from;
    const to = conversion.to;
    if (!floating(from) || floating(to)) {
        return false;
    }
    if (operand === null) {
        return true;
    }
    let calculation = new Calculation();
    return calculation.convert(operand, from, to) === null;
}
