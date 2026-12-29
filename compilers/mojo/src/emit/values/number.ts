import type { Id } from "@base/identity/id";
import { IdList } from "@base/identity/list";
import type { Convert } from "@core/operations/compute";
import {
    domainBFloat16,
    domainFloat16,
    domainFloat32,
    domainInt16,
    domainInt32,
    domainInt64,
    domainInt8,
    domainUInt16,
    domainUInt32,
    domainUInt64,
    domainUInt128,
    domainUInt8,
    type NumericDomain,
} from "@names/declarations/standard";
import { Error, is, type mut } from "@platform/core";
import {
    type NumericOperator,
    opAdd,
    opBitAnd,
    opBitOr,
    opBitXor,
    opDivide,
    opMultiply,
    opNegate,
    opPositive,
    opPower,
    opRemainder,
    opShiftLeft,
    opShiftRightUnsigned,
    opSubtract,
    shift,
} from "@syntax/tokens/operators";
import { floating } from "@types/domains/domains";
import { signedInteger } from "@types/domains/numbers";
import type { Arithmetic, Unary } from "@core/operations/compute";
import {
    modeChecked,
    type Relation,
    relationEqual,
    relationGreater,
    relationGreaterEqual,
    relationLess,
    relationLessEqual,
} from "@types/domains/operators";
import { numberKind, numberType } from "../../layout/shape.js";
import {
    runtimeDivide,
    runtimeDivideChecked,
    runtimeLeft,
    runtimeLeftChecked,
    runtimeMinus,
    runtimeModulo,
    type RuntimeName,
    runtimeNarrow,
    runtimeNegative,
    runtimePlus,
    runtimePower,
    runtimePowerchecked,
    runtimeQuotient,
    runtimeRemainder,
    runtimeRemainder32,
    runtimeRemainder64,
    runtimeRemainder16,
    runtimeRight,
    runtimeTimes,
    runtimeToBfloat,
    runtimeToHalf,
    runtimeWhole,
} from "../../runtime/catalog.js";
import { type Expression, Specialize } from "../../tree/expression.js";
import { Intrinsic } from "../../tree/intrinsic.js";
import { FloatLiteral, IntegerLiteral } from "../../tree/literal.js";
import {
    type BinaryOperator,
    operatorAdd,
    operatorBitAnd,
    operatorBitOr,
    operatorBitXor,
    operatorComplement,
    operatorDivide,
    operatorEqual,
    operatorFloorDivide,
    operatorGreater,
    operatorGreaterEqual,
    operatorLess,
    operatorLessEqual,
    operatorModulo,
    operatorMultiply,
    operatorNegate,
    operatorNotEqual,
    operatorPower,
    operatorShiftLeft,
    operatorShiftRight,
    operatorSubtract,
} from "../../tree/operator.js";
import type { Type } from "../../tree/type.js";
import { binary, type ExpressionId, invoke, invoke1, reference, unary } from "../frame/expression.js";
import { literal } from "../frame/frame.js";
import type { Link } from "../frame/link.js";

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

function converted(link: mut<Link>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    const type = link.tree.expressions.add(numberType(domain));
    return invoke1(link.tree, type, value);
}

// A literal has no type of its own in Mojo. Here it gets one.
export function typed(link: mut<Link>, domain: NumericDomain, value: ExpressionId): ExpressionId {
    return literal(link.tree, value) ? converted(link, domain, value) : value;
}

// The same with a type of the output. A text and a truth value need none.
export function typedAs(link: mut<Link>, type: Id<Type>, value: ExpressionId): ExpressionId {
    const row = link.tree.expressions.at(value);
    const name = link.tree.types.at(type).name;
    if (!is<Intrinsic>(name) || !is<IntegerLiteral | FloatLiteral>(row)) {
        return value;
    }
    const callee = link.tree.expressions.add(name);
    return invoke1(link.tree, callee, value);
}

// Two literals need a type for one of them.
export function operands(
    link: mut<Link>,
    domain: NumericDomain,
    operator: BinaryOperator,
    left: ExpressionId,
    right: ExpressionId,
): ExpressionId {
    const first = literal(link.tree, right) ? typed(link, domain, left) : left;
    return binary(link.tree, operator, first, right);
}

function runtime(
    link: mut<Link>,
    name: RuntimeName,
    first: ExpressionId,
    second: ExpressionId | null,
    place: ExpressionId | null,
): ExpressionId {
    const binding = link.runtime(name);
    const callee = reference(link.tree, binding);
    let inputs = new IdList<Expression>();
    inputs.append(first);
    if (second !== null) {
        inputs.append(second);
    }
    if (place !== null) {
        inputs.append(place);
    }
    return invoke(link.tree, callee, inputs);
}

function symbol(operator: NumericOperator): BinaryOperator {
    if (operator.same(opAdd)) {
        return operatorAdd;
    }
    if (operator.same(opSubtract)) {
        return operatorSubtract;
    }
    if (operator.same(opPower)) {
        return operatorPower;
    }
    if (operator.same(opMultiply)) {
        return operatorMultiply;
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
    throw new Error("Expected an operator that all numbers have");
}

function decimalNumber(link: mut<Link>, operation: Arithmetic, left: ExpressionId, right: ExpressionId): ExpressionId {
    const domain = operation.domain;
    if (operation.operator.same(opRemainder)) {
        if (domain.same(domainFloat16) || domain.same(domainBFloat16)) {
            return runtime(link, runtimeRemainder16, left, right, null);
        }
        return runtime(link, domain.same(domainFloat32) ? runtimeRemainder32 : runtimeRemainder64, left, right, null);
    }
    return operands(
        link,
        domain,
        operation.operator.same(opDivide) ? operatorDivide : symbol(operation.operator),
        left,
        right,
    );
}

// `//` and `%` of Mojo round down, which is the same as toward zero without a sign.
function divided(
    link: mut<Link>,
    operation: Arithmetic,
    left: ExpressionId,
    right: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    const domain = operation.domain;
    const rest = operation.operator.same(opRemainder);
    if (place === null && !signedInteger(domain)) {
        return operands(link, domain, rest ? operatorModulo : operatorFloorDivide, left, right);
    }
    const first = typed(link, domain, left);
    if (place === null) {
        return runtime(link, rest ? runtimeRemainder : runtimeQuotient, first, right, null);
    }
    if (rest) {
        return runtime(link, runtimeModulo, first, right, place);
    }
    return runtime(
        link,
        operation.policy.same(modeChecked) ? runtimeDivideChecked : runtimeDivide,
        first,
        right,
        place,
    );
}

// Only called for signed integers.
function unsigned(domain: NumericDomain): NumericDomain {
    if (domain.same(domainInt8)) {
        return domainUInt8;
    }
    if (domain.same(domainInt16)) {
        return domainUInt16;
    }
    if (domain.same(domainInt32)) {
        return domainUInt32;
    }
    return domain.same(domainInt64) ? domainUInt64 : domainUInt128;
}

// `>>>` fills with zeros: Mojo does that for an unsigned type.
function filled(
    link: mut<Link>,
    operation: Arithmetic,
    left: ExpressionId,
    right: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    const domain = operation.domain;
    const other = unsigned(domain);
    const typedLeft = typed(link, domain, left);
    const bits = converted(link, other, typedLeft);
    const result = rightShift(link, other, bits, right, place);
    return converted(link, domain, result);
}

function rightShift(
    link: mut<Link>,
    domain: NumericDomain,
    left: ExpressionId,
    right: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    if (place !== null) {
        const first = typed(link, domain, left);
        return runtime(link, runtimeRight, first, right, place);
    }
    const count = literal(link.tree, right) || domain.same(domainUInt32) ? right : converted(link, domain, right);
    return operands(link, domain, operatorShiftRight, left, count);
}

function shifted(
    link: mut<Link>,
    operation: Arithmetic,
    left: ExpressionId,
    right: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    const domain = operation.domain;
    if (signedInteger(domain) && operation.operator.same(opShiftRightUnsigned)) {
        return filled(link, operation, left, right, place);
    }
    if (!operation.operator.same(opShiftLeft)) {
        return rightShift(link, domain, left, right, place);
    }
    if (place !== null) {
        const first = typed(link, domain, left);
        return runtime(
            link,
            operation.policy.same(modeChecked) ? runtimeLeftChecked : runtimeLeft,
            first,
            right,
            place,
        );
    }
    // Mojo wants the count in the type of the value.
    const count = literal(link.tree, right) || domain.same(domainUInt32) ? right : converted(link, domain, right);
    return operands(link, domain, operatorShiftLeft, left, count);
}

// The result of an operation with two operands. `place` is null if it cannot fail.
export function arithmetic(
    link: mut<Link>,
    operation: Arithmetic,
    left: ExpressionId,
    right: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    const operator = operation.operator;
    if (floating(operation.domain)) {
        return decimalNumber(link, operation, left, right);
    }
    if (operator.same(opPower)) {
        const base = typed(link, operation.domain, left);
        return runtime(link, place === null ? runtimePower : runtimePowerchecked, base, right, place);
    }
    if (shift(operator)) {
        return shifted(link, operation, left, right, place);
    }
    if (operator.same(opDivide) || operator.same(opRemainder)) {
        return divided(link, operation, left, right, place);
    }
    if (place === null) {
        return operands(link, operation.domain, symbol(operator), left, right);
    }
    const first = typed(link, operation.domain, left);
    const name = operator.same(opAdd) ? runtimePlus : operator.same(opSubtract) ? runtimeMinus : runtimeTimes;
    return runtime(link, name, first, right, place);
}

export function single(
    link: mut<Link>,
    operation: Unary,
    operand: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    if (operation.operator.same(opPositive)) {
        return operand;
    }
    const value = typed(link, operation.domain, operand);
    if (!operation.operator.same(opNegate)) {
        return unary(link.tree, operatorComplement, value);
    }
    if (place !== null) {
        return runtime(link, runtimeNegative, value, null, place);
    }
    return unary(link.tree, operatorNegate, value);
}

// name[DType.int32](value, place)
export function checked(
    link: mut<Link>,
    name: RuntimeName,
    to: NumericDomain,
    value: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    const binding = link.runtime(name);
    let types = new IdList<Type>();
    const type: Id<Type> = link.plain(numberKind(to));
    types.append(type);
    const run = link.tree.types.run(types);
    const callee = link.tree.expressions.add(new Specialize(binding, run));
    let inputs = new IdList<Expression>();
    inputs.append(value);
    if (place !== null) {
        inputs.append(place);
    }
    return invoke(link.tree, callee, inputs);
}

export function convert(
    link: mut<Link>,
    conversion: Convert,
    operand: ExpressionId,
    place: ExpressionId | null,
): ExpressionId {
    const from = conversion.from;
    const to = conversion.to;
    if (from.same(to)) {
        return operand;
    }
    const value = typed(link, from, operand);
    if (to.same(domainFloat16)) {
        return runtime(link, runtimeToHalf, value, null, null);
    }
    if (to.same(domainBFloat16)) {
        return runtime(link, runtimeToBfloat, value, null, null);
    }
    if (place === null) {
        return converted(link, to, value);
    }
    return checked(link, floating(from) ? runtimeWhole : runtimeNarrow, to, value, place);
}
