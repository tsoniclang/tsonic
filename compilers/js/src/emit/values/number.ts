import { conversionRule, convertPreserve } from "@types/domains/domains";
import type { Link } from "../frame/link.js";
import type { NumericConversion, NumericOperation } from "@types/domains/operators";
import { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import {
    domainFloat16,
    domainBFloat16,
    domainFloat32,
    domainFloat64,
    domainInt32,
    type NumericDomain,
} from "@names/declarations/standard";
import {
    type NumericOperator,
    opAdd,
    opBitAnd,
    opBitOr,
    opBitXor,
    opComplement,
    opDivide,
    opMultiply,
    opNegate,
    opPositive,
    opPower,
    opRemainder,
    opShiftRight,
    opShiftRightUnsigned,
    opSubtract,
    shift,
} from "@syntax/tokens/operators";
import { floating } from "@types/domains/domains";
import type { NumericBits } from "@platform/bits";
import { signedInteger } from "@types/domains/numbers";
import {
    type Relation,
    relationEqual,
    relationGreater,
    relationGreaterEqual,
    relationLess,
    relationLessEqual,
} from "@types/domains/operators";
import { Error, type mut, type uint32 } from "@platform/core";
import { wide, width } from "../../layout/model/shape.js";
import {
    runtimeRequire128,
    runtimeConversion,
    runtimeDivisor,
    runtimePower,
    runtimePowerWide,
    runtimeRoundBFloat,
    runtimeRound32,
    runtimeShift,
} from "../../runtime/catalog.js";
import {
    intrinsicAsIntN,
    intrinsicAsUintN,
    intrinsicBigInt,
    intrinsicF16round,
    intrinsicFround,
    intrinsicImul,
    intrinsicNumber,
    intrinsicTrunc,
} from "../../tree/intrinsic.js";
import type { Expression } from "../../tree/expression.js";
import { FloatLiteral, TruthLiteral, WideLiteral } from "../../tree/literal.js";
import {
    type BinaryOperator,
    operatorAdd,
    operatorAnd,
    operatorBitAnd,
    operatorBitOr,
    operatorBitXor,
    operatorComplement,
    operatorDivide,
    operatorEqual,
    operatorGreater,
    operatorGreaterEqual,
    operatorLess,
    operatorLessEqual,
    operatorMultiply,
    operatorNegate,
    operatorNot,
    operatorNotEqual,
    operatorPower,
    operatorRemainder,
    operatorShiftLeft,
    operatorShiftRight,
    operatorShiftUnsigned,
    operatorSubtract,
} from "../../tree/operator.js";
import type { Tree } from "../../tree/tree.js";
import {
    binary,
    type ExpressionId,
    integer,
    intrinsic1,
    intrinsic2,
    invoke1,
    reference,
    unary,
} from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";

export function signed(domain: NumericDomain): boolean {
    return signedInteger(domain);
}

export function require128(link: mut<Link>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(value);
    inputs.append(link.tree.addExpression(new TruthLiteral(signed(domain))));
    return link.invoke(runtimeRequire128, inputs);
}

// The high pair supplies the sign. Shift before joining the low pair.
export function wideLiteral(tree: mut<Tree>, domain: NumericDomain, bits: NumericBits): ExpressionId {
    const large = width(domain) === 128;
    const low = tree.addExpression(new WideLiteral(bits.word2, bits.word3, !large && signed(domain)));
    if (!large || (bits.word0 === 0 && bits.word1 === 0)) {
        return low;
    }
    const high = tree.addExpression(new WideLiteral(bits.word0, bits.word1, signed(domain)));
    const count = tree.addExpression(new WideLiteral(0, 64, false));
    const shifted = binary(tree, operatorShiftLeft, high, count);
    return binary(tree, operatorBitOr, shifted, low);
}

export function symbol(operator: NumericOperator): BinaryOperator {
    if (operator.same(opAdd)) {
        return operatorAdd;
    }
    if (operator.same(opSubtract)) {
        return operatorSubtract;
    }
    if (operator.same(opMultiply)) {
        return operatorMultiply;
    }
    if (operator.same(opDivide)) {
        return operatorDivide;
    }
    if (operator.same(opRemainder)) {
        return operatorRemainder;
    }
    if (operator.same(opPower)) {
        return operatorPower;
    }
    if (operator.same(opBitAnd)) {
        return operatorBitAnd;
    }
    if (operator.same(opBitOr)) {
        return operatorBitOr;
    }
    if (operator.same(opBitXor)) {
        return operatorBitXor;
    }
    throw new Error("Expected an operator with two operands");
}

export function relation(relation: Relation): BinaryOperator {
    if (relation.same(relationLess)) {
        return operatorLess;
    }
    if (relation.same(relationLessEqual)) {
        return operatorLessEqual;
    }
    if (relation.same(relationGreater)) {
        return operatorGreater;
    }
    if (relation.same(relationGreaterEqual)) {
        return operatorGreaterEqual;
    }
    return relation.same(relationEqual) ? operatorEqual : operatorNotEqual;
}

// The value of the type that has the same low bits.
export function wrap(tree: mut<Tree>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    if (wide(domain)) {
        return lowBits(tree, domain, value);
    }
    const bits = width(domain);
    if (bits === 32) {
        const zero = integer(tree, 0);
        return binary(tree, signed(domain) ? operatorBitOr : operatorShiftUnsigned, value, zero);
    }
    if (!signed(domain)) {
        const mask = integer(tree, bits === 8 ? 0xff : 0xffff);
        return binary(tree, operatorBitAnd, value, mask);
    }
    const count = integer(tree, 32 - bits);
    const high = binary(tree, operatorShiftLeft, value, count);
    return binary(tree, operatorShiftRight, high, count);
}

// The operand of a check. The other operand was computed before it, so it gets its name first.
function divisor(frame: mut<Frame>, domain: NumericDomain, value: ExpressionId, faultName: string | null): void {
    if (faultName === null) {
        return;
    }
    const zero = wide(domain)
        ? frame.link.tree.addExpression(new WideLiteral(0, 0, false))
        : integer(frame.link.tree, 0);
    const test = binary(frame.link.tree, operatorEqual, value, zero);
    frame.fault(test, runtimeDivisor, faultName);
}

function count(frame: mut<Frame>, domain: NumericDomain, value: ExpressionId, faultName: string | null): void {
    if (faultName === null) {
        return;
    }
    const bits = integer(frame.link.tree, width(domain));
    const test = binary(frame.link.tree, operatorGreaterEqual, value, bits);
    frame.fault(test, runtimeShift, faultName);
}

function divide(
    frame: mut<Frame>,
    operation: NumericOperation,
    first: ExpressionId,
    second: ExpressionId,
    faultName: string | null,
): ExpressionId {
    const domain = operation.domain;
    const left =
        faultName === null || (frame.link.tree.inert(first) && frame.link.tree.scalar(second))
            ? first
            : frame.keep(first, "left");
    const right = faultName === null || frame.link.tree.inert(second) ? second : frame.keep(second, "right");
    divisor(frame, domain, right, faultName);
    const value = binary(frame.link.tree, symbol(operation.operator), left, right);
    // The remainder of a negative number can be -0. Everything else is an integer of the type.
    if (operation.operator.same(opRemainder)) {
        return wide(domain) || !signed(domain) ? value : zeroSign(frame.link.tree, value);
    }
    if (!signed(domain)) {
        return wide(domain) ? value : wrap(frame.link.tree, domain, value);
    }
    return wrap(frame.link.tree, domain, value);
}

// -0 + 0 is 0.
function zeroSign(tree: mut<Tree>, value: ExpressionId): ExpressionId {
    const zero = integer(tree, 0);
    return binary(tree, operatorAdd, value, zero);
}

// The bits of a signed integer as a number that `>>>` can shift, which takes 32 bits itself. A `bigint` has no `>>>`.
function unsignedBits(tree: mut<Tree>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    const bits = width(domain);
    if (bits === 32) {
        return value;
    }
    if (wide(domain)) {
        const count = integer(tree, bits);
        return intrinsic2(tree, intrinsicAsUintN, count, value);
    }
    const mask = integer(tree, bits === 8 ? 0xff : 0xffff);
    return binary(tree, operatorBitAnd, value, mask);
}

function shifted(
    frame: mut<Frame>,
    operation: NumericOperation,
    first: ExpressionId,
    second: ExpressionId,
    faultName: string | null,
): ExpressionId {
    const domain = operation.domain;
    const left =
        faultName === null || (frame.link.tree.inert(first) && frame.link.tree.scalar(second))
            ? first
            : frame.keep(first, "left");
    const right = faultName === null || frame.link.tree.inert(second) ? second : frame.keep(second, "right");
    count(frame, domain, right, faultName);
    const large = wide(domain);
    const amount = large ? intrinsic1(frame.link.tree, intrinsicBigInt, right) : right;
    if (operation.operator.same(opShiftRight)) {
        return binary(
            frame.link.tree,
            large || signed(domain) ? operatorShiftRight : operatorShiftUnsigned,
            left,
            amount,
        );
    }
    if (operation.operator.same(opShiftRightUnsigned)) {
        const bits = unsignedBits(frame.link.tree, domain, left);
        const value = binary(frame.link.tree, large ? operatorShiftRight : operatorShiftUnsigned, bits, amount);
        return wrap(frame.link.tree, domain, value);
    }
    const value = binary(frame.link.tree, operatorShiftLeft, left, amount);
    return wrap(frame.link.tree, domain, value);
}

function multiply(
    frame: mut<Frame>,
    operation: NumericOperation,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId {
    const domain = operation.domain;
    if (width(domain) === 32) {
        const value = intrinsic2(frame.link.tree, intrinsicImul, left, right);
        return signed(domain) ? value : wrap(frame.link.tree, domain, value);
    }
    const value = binary(frame.link.tree, operatorMultiply, left, right);
    return reduced(frame, domain, value);
}

// Reduces a wide result, and remembers what it was before. A sum that takes the result can use that.
function reduced(frame: mut<Frame>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    const result = wrap(frame.link.tree, domain, value);
    if (wide(domain)) {
        frame.exact.insert(result.position, 0, value.position);
    }
    return result;
}

// The result of a nested operation of the same width without its last reduction. The outer one gives the same number.
function exact(frame: Frame, value: ExpressionId): ExpressionId {
    const found = frame.exact.lookup(value.position, 0);
    return found === null ? value : new Id<Expression>(found);
}

function raised(
    frame: mut<Frame>,
    operation: NumericOperation,
    base: ExpressionId,
    exponent: ExpressionId,
): ExpressionId {
    const domain = operation.domain;
    const large = wide(domain);
    const low = large ? runtimePowerWide : runtimePower;
    let inputs = new IdList<Expression>();
    inputs.append(base);
    inputs.append(exponent);
    if (large) {
        inputs.append(integer(frame.link.tree, width(domain)));
    }
    const value = frame.link.invoke(low, inputs);
    return domain.same(domainInt32) ? value : wrap(frame.link.tree, domain, value);
}

function bitwise(operator: NumericOperator): boolean {
    return operator.same(opBitAnd) || operator.same(opBitOr) || operator.same(opBitXor);
}

// A later integer conversion already maps both signs of zero to the same value.
function underCoercion(tree: Tree, value: ExpressionId): ExpressionId {
    const addition = tree.binary(value);
    if (addition !== null && addition.operator.same(operatorAdd)) {
        const zero = tree.magnitude(addition.right);
        const remainder = tree.binary(addition.left);
        if (zero !== null && zero === 0 && remainder !== null && remainder.operator.same(operatorRemainder)) {
            return addition.left;
        }
    }
    return value;
}

function lowMask(tree: Tree, value: ExpressionId): boolean {
    const mask = tree.magnitude(value);
    return mask !== null && mask < 0x80000000;
}

// The result of an operation with two operands. `faultName` is null if it cannot fail. Its checks become statements of the frame.
export function arithmetic(
    frame: mut<Frame>,
    operation: NumericOperation,
    left: ExpressionId,
    right: ExpressionId,
    faultName: string | null,
): ExpressionId {
    const domain = operation.domain;
    const operator = operation.operator;
    if (floating(domain)) {
        const value = binary(frame.link.tree, symbol(operator), left, right);
        if (domain.same(domainFloat16)) {
            return intrinsic1(frame.link.tree, intrinsicF16round, value);
        }
        if (domain.same(domainBFloat16)) {
            return frame.link.invoke1(runtimeRoundBFloat, value);
        }
        return domain.same(domainFloat32) ? intrinsic1(frame.link.tree, intrinsicFround, value) : value;
    }
    if (shift(operator)) {
        return shifted(frame, operation, left, right, faultName);
    }
    if (operator.same(opDivide) || operator.same(opRemainder)) {
        return divide(frame, operation, left, right, faultName);
    }
    if (operator.same(opPower)) {
        return raised(frame, operation, left, right);
    }
    if (operator.same(opMultiply)) {
        return multiply(frame, operation, left, right);
    }
    if (wide(domain) && !bitwise(operator)) {
        const first = exact(frame, left);
        const second = exact(frame, right);
        const sum = binary(frame.link.tree, symbol(operator), first, second);
        return reduced(frame, domain, sum);
    }
    const a = underCoercion(frame.link.tree, left);
    const b = underCoercion(frame.link.tree, right);
    const symbolOf = symbol(operator);
    const value = binary(frame.link.tree, symbolOf, a, b);
    if (symbolOf.same(operatorBitAnd) && (lowMask(frame.link.tree, a) || lowMask(frame.link.tree, b))) {
        return value;
    }
    if (bitwise(operator)) {
        // Bit operations on a uint32 give a signed number. Every other type keeps its range.
        return width(domain) === 32 && !signed(domain) ? wrap(frame.link.tree, domain, value) : value;
    }
    return wrap(frame.link.tree, domain, value);
}

export function single(frame: mut<Frame>, operation: NumericOperation, operand: ExpressionId): ExpressionId {
    const domain = operation.domain;
    if (operation.operator.same(opPositive)) {
        return operand;
    }
    if (operation.operator.same(opComplement)) {
        const value = unary(frame.link.tree, operatorComplement, operand);
        return signed(domain) ? value : wrap(frame.link.tree, domain, value);
    }
    if (!operation.operator.same(opNegate)) {
        throw new Error("Expected an operator with one operand");
    }
    if (floating(domain)) {
        return unary(frame.link.tree, operatorNegate, operand);
    }
    const value = unary(frame.link.tree, operatorNegate, operand);
    return wrap(frame.link.tree, domain, value);
}

function toFloat(frame: mut<Frame>, from: NumericDomain, to: NumericDomain, value: ExpressionId): ExpressionId {
    if (to.same(domainBFloat16)) {
        return frame.link.invoke1(runtimeRoundBFloat, value);
    }
    if (to.same(domainFloat16)) {
        const input = wide(from) ? intrinsic1(frame.link.tree, intrinsicNumber, value) : value;
        return intrinsic1(frame.link.tree, intrinsicF16round, input);
    }
    if (to.same(domainFloat64)) {
        return wide(from) ? intrinsic1(frame.link.tree, intrinsicNumber, value) : value;
    }
    if (wide(from)) {
        const round = frame.link.runtime(runtimeRound32);
        const callee = reference(frame.link.tree, round);
        return invoke1(frame.link.tree, callee, value);
    }
    return !floating(from) && width(from) < 32 ? value : intrinsic1(frame.link.tree, intrinsicFround, value);
}

function power(tree: mut<Tree>, exponent: uint32, negative: boolean): ExpressionId {
    const sign: uint32 = negative ? 0x8000_0000 : 0;
    const high = ((exponent + 1023) << 20) | sign;
    return tree.addExpression(new FloatLiteral(high, 0, false));
}

function truncate(frame: mut<Frame>, to: NumericDomain, value: ExpressionId, faultName: string | null): ExpressionId {
    const whole = intrinsic1(frame.link.tree, intrinsicTrunc, value);
    if (!wide(to)) {
        const exact = zeroSign(frame.link.tree, whole);
        if (faultName === null) {
            return exact;
        }
        const kept = frame.keep(exact, "exact");
        const wrapped = wrap(frame.link.tree, to, kept);
        const differs = binary(frame.link.tree, operatorNotEqual, kept, wrapped);
        frame.fault(differs, runtimeConversion, faultName);
        return kept;
    }
    if (faultName === null) {
        return intrinsic1(frame.link.tree, intrinsicBigInt, whole);
    }
    const kept = frame.keep(whole, "whole");
    const magnitude = signed(to) ? width(to) - 1 : width(to);
    const lower = signed(to) ? power(frame.link.tree, magnitude, true) : integer(frame.link.tree, 0);
    const upper = power(frame.link.tree, magnitude, false);
    const above = binary(frame.link.tree, operatorGreaterEqual, kept, lower);
    const below = binary(frame.link.tree, operatorLess, kept, upper);
    const inside = binary(frame.link.tree, operatorAnd, above, below);
    // Written with `!` because every comparison with NaN is false.
    const outside = unary(frame.link.tree, operatorNot, inside);
    frame.fault(outside, runtimeConversion, faultName);
    return intrinsic1(frame.link.tree, intrinsicBigInt, kept);
}

// The `bigint` with the low bits of another one, in the range of the type.
function lowBits(tree: mut<Tree>, to: NumericDomain, value: ExpressionId): ExpressionId {
    const bits = integer(tree, width(to));
    return intrinsic2(tree, signed(to) ? intrinsicAsIntN : intrinsicAsUintN, bits, value);
}

export function convert(
    frame: mut<Frame>,
    conversion: NumericConversion,
    value: ExpressionId,
    faultName: string | null,
): ExpressionId {
    const from = conversion.from;
    const to = conversion.to;
    if (conversionRule(from, to).same(convertPreserve)) {
        return value;
    }
    if (floating(to)) {
        return toFloat(frame, from, to, value);
    }
    if (floating(from)) {
        return truncate(frame, to, value, faultName);
    }
    if (wide(from) && !wide(to)) {
        const kept = lowBits(frame.link.tree, to, value);
        return intrinsic1(frame.link.tree, intrinsicNumber, kept);
    }
    const input = !wide(from) && wide(to) ? intrinsic1(frame.link.tree, intrinsicBigInt, value) : value;
    if (width(to) > width(from) && (signed(to) || !signed(from))) {
        return input;
    }
    return wrap(frame.link.tree, to, input);
}
