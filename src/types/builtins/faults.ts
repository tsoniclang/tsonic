import type { NumericDomain } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import type { uint32 } from "../../platform/core.js";
import { opDivide, opPower, opRemainder, opShiftLeft, shift } from "../../syntax/tokens/operators.js";
import { Calculation } from "../domains/arithmetic.js";
import { floating } from "../domains/domains.js";
import { signedInteger, widthOf, within } from "../domains/numbers.js";
import { modeChecked, type NumericConversion, type NumericOperation } from "../domains/operators.js";

// Whether an operation on numbers can fail. An operand that is not known is null, and can be any number of its domain.

function zero(bits: NumericBits): boolean { return (bits.word0 | bits.word1 | bits.word2 | bits.word3) === 0; }

function minusOne(bits: NumericBits, domain: NumericDomain): boolean {
    if (!signedInteger(domain)) return false;
    const width = widthOf(domain);
    const all: uint32 = 0xffff_ffff;
    if (width < 32) return bits.word3 === (all >> (32 - width));
    if (width === 128) return (bits.word0 & bits.word1 & bits.word2 & bits.word3) === all;
    return bits.word3 === all && (width === 32 || bits.word2 === all);
}

// The least number of a signed domain has no positive counterpart.
export function isMinimum(domain: NumericDomain, bits: NumericBits): boolean {
    if (!signedInteger(domain)) return false;
    const width = widthOf(domain);
    const sign: uint32 = 0x8000_0000;
    if (width === 128) return bits.word0 === sign && (bits.word1 | bits.word2 | bits.word3) === 0;
    if (width > 32) return bits.word3 === 0 && bits.word2 === sign;
    return bits.word3 === (sign >> (32 - width));
}

function calculationFails(operation: NumericOperation, left: NumericBits, right: NumericBits | null): boolean {
    let calculation = new Calculation();
    return calculation.calculate(operation.operator, operation.domain, operation.policy, left, right) === null;
}

export function unaryFails(operation: NumericOperation, operand: NumericBits | null): boolean {
    if (!operation.policy.same(modeChecked)) return false;
    return operand === null || calculationFails(operation, operand, null);
}

export function shiftWidth(operation: NumericOperation): uint32 | null {
    return shift(operation.operator) ? widthOf(operation.domain) : null;
}

// The count of a shift is a uint32.
export function arithmeticFails(operation: NumericOperation, left: NumericBits | null, right: NumericBits | null): boolean {
    const operator = operation.operator;
    const domain = operation.domain;
    if (floating(domain)) return false;
    if (left !== null && right !== null) return calculationFails(operation, left, right);
    const checked = operation.policy.same(modeChecked);
    if (shift(operator)) {
        if (right === null || right.word3 >= widthOf(domain)) return true;
        return checked && operator.same(opShiftLeft) && !zero(right);
    }
    if (operator.same(opDivide)) return right === null || zero(right) || (checked && minusOne(right, domain));
    if (operator.same(opRemainder)) return right === null || zero(right);
    if (operator.same(opPower) && right !== null && right.word3 <= 1) return false;
    return checked;
}

export function conversionFails(conversion: NumericConversion, operand: NumericBits | null): boolean {
    const from = conversion.from;
    const to = conversion.to;
    const policy = conversion.policy;
    if (from.same(to) || floating(to)) return false;
    if (!floating(from) && (!policy.same(modeChecked) || within(from, to))) return false;
    if (operand === null) return true;
    let calculation = new Calculation();
    return calculation.convert(operand, from, to, policy) === null;
}
