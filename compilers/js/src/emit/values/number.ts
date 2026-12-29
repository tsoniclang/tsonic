import type { Link } from "../frame/link.js";
import type { Arithmetic, Convert, Unary } from "@core/operations/compute";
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
import { NumericBits } from "@platform/bits";
import { signedInteger, within } from "@types/domains/numbers";
import {
    modeChecked,
    type Relation,
    relationEqual,
    relationGreater,
    relationGreaterEqual,
    relationLess,
    relationLessEqual,
} from "@types/domains/operators";
import { Error, is, type mut, type uint32 } from "@platform/core";
import { wide, width } from "../../layout/model/shape.js";
import {
    runtimeRequire128,
    runtimeConversion,
    runtimeDivisor,
    runtimeExactPower,
    runtimeExactPowerWide,
    runtimeOverflow,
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
import { FloatLiteral, IntegerLiteral, TruthLiteral, WideLiteral } from "../../tree/literal.js";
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
import type { FaultSite, Frame } from "../frame/frame.js";

export function signed(domain: NumericDomain): boolean {
    return signedInteger(domain);
}

export function require128(link: mut<Link>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    let inputs = new IdList<Expression>();
    inputs.append(value);
    inputs.append(link.tree.expressions.add(new TruthLiteral(signed(domain))));
    return link.invoke(runtimeRequire128, inputs);
}

// The high pair supplies the sign. Shift before joining the low pair.
export function wideLiteral(tree: mut<Tree>, domain: NumericDomain, bits: NumericBits): ExpressionId {
    const large = width(domain) === 128;
    const low = tree.expressions.add(new WideLiteral(bits.word2, bits.word3, !large && signed(domain)));
    if (!large || (bits.word0 === 0 && bits.word1 === 0)) {
        return low;
    }
    const high = tree.expressions.add(new WideLiteral(bits.word0, bits.word1, signed(domain)));
    const count = tree.expressions.add(new WideLiteral(0, 64, false));
    const shifted = binary(tree, operatorShiftLeft, high, count);
    return binary(tree, operatorBitOr, shifted, low);
}

// Appends the smallest and the largest number of an integer type.
export function appendLimits(tree: mut<Tree>, domain: NumericDomain, inputs: mut<IdList<Expression>>): void {
    const negative = signed(domain);
    if (wide(domain)) {
        const sign: uint32 = negative ? 0x8000_0000 : 0;
        const all: uint32 = 0xffff_ffff;
        const large = width(domain) === 128;
        const min = large ? new NumericBits(sign, 0, 0, 0) : new NumericBits(0, 0, sign, 0);
        const max = large ? new NumericBits(all - sign, all, all, all) : new NumericBits(0, 0, all - sign, all);
        inputs.append(wideLiteral(tree, domain, min));
        inputs.append(wideLiteral(tree, domain, max));
        return;
    }
    const all: uint32 = 0xffff_ffff >> (32 - width(domain));
    const largest = negative ? all >> 1 : all;
    inputs.append(tree.expressions.add(new IntegerLiteral(negative, negative ? largest + 1 : 0)));
    inputs.append(integer(tree, largest));
}

function symbol(operator: NumericOperator): BinaryOperator {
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

// Fails unless the exact value has the type. A value that is too large, or NaN, differs from its wrapped value.
function check(frame: mut<Frame>, domain: NumericDomain, value: ExpressionId, site: FaultSite | null): ExpressionId {
    if (site === null) {
        return value;
    }
    const kept = frame.keep(value, null);
    const wrapped = wrap(frame.link.tree, domain, kept);
    const differs = binary(frame.link.tree, operatorNotEqual, kept, wrapped);
    frame.fault(differs, runtimeOverflow, site);
    return kept;
}

// The operand of a check. The other operand was computed before it, so it gets its name first.
function divisor(frame: mut<Frame>, domain: NumericDomain, value: ExpressionId, site: FaultSite | null): void {
    if (site === null || constantOther(frame.link.tree, value)) {
        return;
    }
    const zero = wide(domain)
        ? frame.link.tree.expressions.add(new WideLiteral(0, 0, false))
        : integer(frame.link.tree, 0);
    const test = binary(frame.link.tree, operatorEqual, value, zero);
    frame.fault(test, runtimeDivisor, site);
}

function constantOther(tree: Tree, value: ExpressionId): boolean {
    const row = tree.expressions.at(value);
    if (is<IntegerLiteral>(row)) {
        return row.magnitude !== 0;
    }
    return is<WideLiteral>(row) && (row.high !== 0 || row.low !== 0);
}

function count(frame: mut<Frame>, domain: NumericDomain, value: ExpressionId, site: FaultSite | null): void {
    if (site === null) {
        return;
    }
    const row = frame.link.tree.expressions.at(value);
    if (is<IntegerLiteral>(row) && row.magnitude < width(domain)) {
        return;
    }
    const bits = integer(frame.link.tree, width(domain));
    const test = binary(frame.link.tree, operatorGreaterEqual, value, bits);
    frame.fault(test, runtimeShift, site);
}

function divide(
    frame: mut<Frame>,
    operation: Arithmetic,
    first: ExpressionId,
    second: ExpressionId,
    site: FaultSite | null,
): ExpressionId {
    const domain = operation.domain;
    const left = frame.keep(first, null);
    const right = frame.keep(second, null);
    divisor(frame, domain, right, site);
    const value = binary(frame.link.tree, symbol(operation.operator), left, right);
    // The remainder of a negative number can be -0. Everything else is an integer of the type.
    if (operation.operator.same(opRemainder)) {
        return wide(domain) || !signed(domain) ? value : zeroSign(frame.link.tree, value);
    }
    if (!signed(domain)) {
        return wide(domain) ? value : wrap(frame.link.tree, domain, value);
    }
    if (!operation.policy.same(modeChecked)) {
        return wrap(frame.link.tree, domain, value);
    }
    if (wide(domain)) {
        return check(frame, domain, value, site);
    }
    const whole = intrinsic1(frame.link.tree, intrinsicTrunc, value);
    const exact = zeroSign(frame.link.tree, whole);
    return check(frame, domain, exact, site);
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
    operation: Arithmetic,
    first: ExpressionId,
    second: ExpressionId,
    site: FaultSite | null,
): ExpressionId {
    const domain = operation.domain;
    const left = frame.keep(first, null);
    const right = frame.keep(second, null);
    count(frame, domain, right, site);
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
    const checked = operation.policy.same(modeChecked);
    if (!checked || large) {
        const value = binary(frame.link.tree, operatorShiftLeft, left, amount);
        return checked ? check(frame, domain, value, site) : wrap(frame.link.tree, domain, value);
    }
    // The shift of a number would drop the bits that the check looks for.
    const two = integer(frame.link.tree, 2);
    const factor = binary(frame.link.tree, operatorPower, two, amount);
    const exact = binary(frame.link.tree, operatorMultiply, left, factor);
    return check(frame, domain, exact, site);
}

function multiply(
    frame: mut<Frame>,
    operation: Arithmetic,
    left: ExpressionId,
    right: ExpressionId,
    site: FaultSite | null,
): ExpressionId {
    const domain = operation.domain;
    const checked = operation.policy.same(modeChecked);
    if (!checked && width(domain) === 32) {
        const value = intrinsic2(frame.link.tree, intrinsicImul, left, right);
        return signed(domain) ? value : wrap(frame.link.tree, domain, value);
    }
    const value = binary(frame.link.tree, operatorMultiply, left, right);
    if (!checked) {
        return wrap(frame.link.tree, domain, value);
    }
    // A product of zero and a negative number is -0.
    const exact = signed(domain) && !wide(domain) ? zeroSign(frame.link.tree, value) : value;
    return check(frame, domain, exact, site);
}

function raised(
    frame: mut<Frame>,
    operation: Arithmetic,
    base: ExpressionId,
    exponent: ExpressionId,
    site: FaultSite | null,
): ExpressionId {
    const domain = operation.domain;
    const large = wide(domain);
    const checked = operation.policy.same(modeChecked);
    const exact = large ? runtimeExactPowerWide : runtimeExactPower;
    const low = large ? runtimePowerWide : runtimePower;
    let inputs = new IdList<Expression>();
    inputs.append(base);
    inputs.append(exponent);
    if (large) {
        inputs.append(integer(frame.link.tree, width(domain)));
    }
    const value = frame.link.invoke(checked ? exact : low, inputs);
    if (checked) {
        return check(frame, domain, value, site);
    }
    return domain.same(domainInt32) ? value : wrap(frame.link.tree, domain, value);
}

function bitwise(operator: NumericOperator): boolean {
    return operator.same(opBitAnd) || operator.same(opBitOr) || operator.same(opBitXor);
}

// The result of an operation with two operands. `site` is null if it cannot fail. Its checks become statements of the frame.
export function arithmetic(
    frame: mut<Frame>,
    operation: Arithmetic,
    left: ExpressionId,
    right: ExpressionId,
    site: FaultSite | null,
    reducedBySum: boolean,
): ExpressionId {
    const domain = operation.domain;
    const operator = operation.operator;
    if (reducedBySum) {
        return binary(frame.link.tree, symbol(operator), left, right);
    }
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
        return shifted(frame, operation, left, right, site);
    }
    if (operator.same(opDivide) || operator.same(opRemainder)) {
        return divide(frame, operation, left, right, site);
    }
    if (operator.same(opPower)) {
        return raised(frame, operation, left, right, site);
    }
    if (operator.same(opMultiply)) {
        return multiply(frame, operation, left, right, site);
    }
    const value = binary(frame.link.tree, symbol(operator), left, right);
    if (bitwise(operator)) {
        // Bit operations on a uint32 give a signed number. Every other type keeps its range.
        return width(domain) === 32 && !signed(domain) ? wrap(frame.link.tree, domain, value) : value;
    }
    return operation.policy.same(modeChecked)
        ? check(frame, domain, value, site)
        : wrap(frame.link.tree, domain, value);
}

export function single(
    frame: mut<Frame>,
    operation: Unary,
    operand: ExpressionId,
    site: FaultSite | null,
): ExpressionId {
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
    if (!operation.policy.same(modeChecked)) {
        const value = unary(frame.link.tree, operatorNegate, operand);
        return wrap(frame.link.tree, domain, value);
    }
    if (wide(domain)) {
        const exact = unary(frame.link.tree, operatorNegate, operand);
        return check(frame, domain, exact, site);
    }
    // 0 - 0 is 0, and -(0) is -0.
    const zero = integer(frame.link.tree, 0);
    const exact = binary(frame.link.tree, operatorSubtract, zero, operand);
    return check(frame, domain, exact, site);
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
    return tree.expressions.add(new FloatLiteral(high, 0, false));
}

function truncate(frame: mut<Frame>, to: NumericDomain, value: ExpressionId, site: FaultSite | null): ExpressionId {
    const whole = intrinsic1(frame.link.tree, intrinsicTrunc, value);
    if (!wide(to)) {
        const exact = zeroSign(frame.link.tree, whole);
        if (site === null) {
            return exact;
        }
        const kept = frame.keep(exact, null);
        const wrapped = wrap(frame.link.tree, to, kept);
        const differs = binary(frame.link.tree, operatorNotEqual, kept, wrapped);
        frame.fault(differs, runtimeConversion, site);
        return kept;
    }
    if (site === null) {
        return intrinsic1(frame.link.tree, intrinsicBigInt, whole);
    }
    const kept = frame.keep(whole, null);
    const magnitude = signed(to) ? width(to) - 1 : width(to);
    const lower = signed(to) ? power(frame.link.tree, magnitude, true) : integer(frame.link.tree, 0);
    const upper = power(frame.link.tree, magnitude, false);
    const above = binary(frame.link.tree, operatorGreaterEqual, kept, lower);
    const below = binary(frame.link.tree, operatorLess, kept, upper);
    const inside = binary(frame.link.tree, operatorAnd, above, below);
    // Written with `!` because every comparison with NaN is false.
    const outside = unary(frame.link.tree, operatorNot, inside);
    frame.fault(outside, runtimeConversion, site);
    return intrinsic1(frame.link.tree, intrinsicBigInt, kept);
}

// The `bigint` with the low bits of another one, in the range of the type.
function lowBits(tree: mut<Tree>, to: NumericDomain, value: ExpressionId): ExpressionId {
    const bits = integer(tree, width(to));
    return intrinsic2(tree, signed(to) ? intrinsicAsIntN : intrinsicAsUintN, bits, value);
}

function narrow(
    frame: mut<Frame>,
    to: NumericDomain,
    checked: boolean,
    value: ExpressionId,
    site: FaultSite | null,
): ExpressionId {
    if (!checked) {
        const kept = lowBits(frame.link.tree, to, value);
        return intrinsic1(frame.link.tree, intrinsicNumber, kept);
    }
    if (site === null) {
        return intrinsic1(frame.link.tree, intrinsicNumber, value);
    }
    const source = frame.keep(value, null);
    const low = lowBits(frame.link.tree, to, source);
    const differs = binary(frame.link.tree, operatorNotEqual, source, low);
    frame.fault(differs, runtimeOverflow, site);
    return intrinsic1(frame.link.tree, intrinsicNumber, source);
}

export function convert(
    frame: mut<Frame>,
    conversion: Convert,
    value: ExpressionId,
    site: FaultSite | null,
): ExpressionId {
    const from = conversion.from;
    const to = conversion.to;
    if (from.same(to)) {
        return value;
    }
    if (floating(to)) {
        return toFloat(frame, from, to, value);
    }
    if (floating(from)) {
        return truncate(frame, to, value, site);
    }
    const checked = conversion.policy.same(modeChecked);
    if (wide(from) && !wide(to)) {
        return narrow(frame, to, checked, value, site);
    }
    const input = !wide(from) && wide(to) ? intrinsic1(frame.link.tree, intrinsicBigInt, value) : value;
    if (within(from, to)) {
        return input;
    }
    return checked ? check(frame, to, input, site) : wrap(frame.link.tree, to, input);
}
