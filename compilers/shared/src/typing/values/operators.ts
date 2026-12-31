import { numericChoices } from "../../types/formation/scalar-choices.js";
import { WrappingOperator } from "../../names/declarations/core.js";
import { shiftLimit } from "../rows/bounds.js";
import { issueBODY03 } from "../../diagnostics/codes.js";
import { Advice } from "../../diagnostics/detail.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, type mut } from "../../platform/core.js";
import {
    type BinaryOperator,
    binaryAdd,
    binarySubtract,
    binaryMultiply,
    binaryDivide,
    binaryRemainder,
    binaryBitAnd,
    binaryBitOr,
    binaryBitXor,
    binaryShiftLeft,
    binaryShiftRight,
    binaryShiftRightUnsigned,
    binaryPower,
    binaryLess,
    binaryLessEqual,
    binaryGreater,
    binaryGreaterEqual,
    type UnaryOperator,
    unaryPlus,
    unaryMinus,
    unaryComplement,
} from "../../syntax/tokens/operation-roles.js";
import {
    comparison,
    integerOnly,
    type NumericOperator,
    opAdd,
    opBitAnd,
    opBitOr,
    opBitXor,
    opComplement,
    opDivide,
    opGreater,
    opGreaterEqual,
    opLess,
    opLessEqual,
    opMultiply,
    opNegate,
    opPositive,
    opRemainder,
    opPower,
    opShiftLeft,
    opShiftRight,
    opShiftRightUnsigned,
    opSubtract,
    shift,
} from "../../syntax/tokens/operators.js";
import { appendText, createText, finishText } from "../../platform/unicode.js";
import type { NumericBits } from "../../platform/bits.js";
import { Kind, kindApplication, kindVariable, kindNever, kindUInt32, numeric } from "../../types/domains/domains.js";
import { arithmeticFails } from "../../types/builtins/faults.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { OpenOperation, ScalarSet, shifts, type SelectedOperation } from "../../types/builtins/open-numbers.js";
import {
    NumericOperation,
    type Relation,
    relationGreater,
    relationGreaterEqual,
    relationLess,
    relationLessEqual,
} from "../../types/domains/operators.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { Context, Expectation } from "../context/context.js";
import type { TypedRows } from "../rows/body.js";
import type { ExpressionId, TypedExpression } from "../rows/expressions.js";
import { operandMismatch, term } from "../places/findings.js";

const mixedPower =
    "The exponent is a uint32 for an integer and a float for a float. Name only one of the two kinds in the bound.";

export function binaryOperator(operator: BinaryOperator): NumericOperator | null {
    if (operator.same(binaryAdd)) {
        return opAdd;
    }
    if (operator.same(binarySubtract)) {
        return opSubtract;
    }
    if (operator.same(binaryMultiply)) {
        return opMultiply;
    }
    if (operator.same(binaryDivide)) {
        return opDivide;
    }
    if (operator.same(binaryRemainder)) {
        return opRemainder;
    }
    if (operator.same(binaryPower)) {
        return opPower;
    }
    if (operator.same(binaryBitAnd)) {
        return opBitAnd;
    }
    if (operator.same(binaryBitOr)) {
        return opBitOr;
    }
    if (operator.same(binaryBitXor)) {
        return opBitXor;
    }
    if (operator.same(binaryShiftLeft)) {
        return opShiftLeft;
    }
    if (operator.same(binaryShiftRight)) {
        return opShiftRight;
    }
    if (operator.same(binaryShiftRightUnsigned)) {
        return opShiftRightUnsigned;
    }
    if (operator.same(binaryLess)) {
        return opLess;
    }
    if (operator.same(binaryLessEqual)) {
        return opLessEqual;
    }
    if (operator.same(binaryGreater)) {
        return opGreater;
    }
    if (operator.same(binaryGreaterEqual)) {
        return opGreaterEqual;
    }
    return null;
}

export function unaryOperator(operator: UnaryOperator): NumericOperator | null {
    if (operator.same(unaryPlus)) {
        return opPositive;
    }
    if (operator.same(unaryMinus)) {
        return opNegate;
    }
    if (operator.same(unaryComplement)) {
        return opComplement;
    }
    return null;
}

export function orderedRelation(operator: NumericOperator): Relation | null {
    if (operator.same(opLess)) {
        return relationLess;
    }
    if (operator.same(opLessEqual)) {
        return relationLessEqual;
    }
    if (operator.same(opGreater)) {
        return relationGreater;
    }
    if (operator.same(opGreaterEqual)) {
        return relationGreaterEqual;
    }
    return null;
}

// What stands behind the operator: a count for a shift and for the power of an integer, otherwise a value of the same type.
export function secondType(context: Context, operator: NumericOperator, first: TypeId): TypeId {
    const types = context.headers.types();
    if (shift(operator)) {
        return types.existingPrimitive(kindUInt32);
    }
    if (!operator.same(opPower)) {
        return first;
    }
    const set = numericChoices(types, context.declared(first), false);
    return set !== null && set.first(false) !== null ? first : types.existingPrimitive(kindUInt32);
}

export class ArithmeticRequest implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly operator: NumericOperator | WrappingOperator;
    readonly expected: Expectation;

    constructor(node: NodeId, operator: NumericOperator | WrappingOperator, expected: Expectation) {
        this.node = node;
        this.operator = operator;
        this.expected = expected;
    }
}

export function shiftInRange(
    context: Context,
    operation: SelectedOperation,
    rows: TypedRows,
    site: NodeId,
    right: ExpressionId,
): Finding | null {
    const count = rows.known.constant(rows.expressions, right);
    if (!shifts(operation)) {
        return null;
    }
    const domains = is<OpenOperation>(operation)
        ? numericChoices(context.headers.types(), context.declared(operation.type), false)
        : ScalarSet.of(operation.domain);
    return domains === null ? null : shiftLimit(context.bindings.syntax(), site, domains, count);
}

// Whether the operation can fail with what is known about its operands. A value of a type parameter is never known.
export function canFail(context: Context, operation: SelectedOperation, right: NumericBits | null): boolean {
    if (is<NumericOperation>(operation)) {
        return arithmeticFails(operation, right);
    }
    const set = numericChoices(context.headers.types(), context.declared(operation.type), false);
    if (set === null) {
        throw new Error("Expected numeric types");
    }
    return operation.fails(set, right);
}

function boundSymbol(operator: NumericOperator): string | null {
    if (operator.same(opAdd)) {
        return "+";
    }
    if (operator.same(opSubtract)) {
        return "-";
    }
    if (operator.same(opMultiply)) {
        return "*";
    }
    if (operator.same(opDivide)) {
        return "/";
    }
    return operator.same(opRemainder) ? "%" : null;
}

function missingBound(name: string, operator: NumericOperator, symbol: string, parameter: boolean): string {
    let text = createText();
    appendText(text, name);
    appendText(text, " has no ");
    appendText(text, symbol);
    if (parameter) {
        appendText(text, ". Add the bound ");
        appendText(text, operator.label);
        appendText(text, ".");
    } else {
        appendText(text, ". No bound here promises one.");
    }
    return finishText(text);
}

export function arithmetic(
    context: Context,
    request: ArithmeticRequest,
    left: TypedExpression,
    right: TypedExpression | null,
    reports: mut<Reports>,
): SelectedOperation | null {
    const types = context.headers.types();
    const syntax = context.bindings.syntax();
    const first = types.kind(left.type);
    const requested = request.operator;
    const operator = is<WrappingOperator>(requested) ? requested.operator : requested;
    const integers = is<WrappingOperator>(requested) || integerOnly(operator);
    let type = left.type;
    if (first.same(kindNever)) {
        if (right !== null && !shift(operator) && !operator.same(opPower)) {
            type = right.type;
        }
        const expected = request.expected;
        if (
            numericChoices(types, context.declared(type), false) === null &&
            expected !== null &&
            !comparison(operator)
        ) {
            type = expected;
        }
    }
    const set = numericChoices(types, context.declared(type), false);
    const wrong = set === null || !integers ? null : set.first(false);
    if (set === null || wrong !== null) {
        if (!is<WrappingOperator>(requested) && (first.same(kindVariable) || first.same(kindApplication))) {
            const symbol = boundSymbol(operator);
            if (symbol !== null) {
                const actual = term(context, left.type);
                const reason = missingBound(actual.text, operator, symbol, first.same(kindVariable));
                reports.report(
                    Finding.advised(
                        new Advice(issueBODY03.diagnostic, "Numeric", actual, reason),
                        syntax.span(left.node),
                        null,
                    ),
                );
                return null;
            }
        }
        const expected = integers ? "Integer" : "Numeric";
        const actual =
            wrong !== null && numericChoices(types, context.declared(left.type), true) !== null
                ? types.existingPrimitive(new Kind(wrong))
                : left.type;
        reports.report(operandMismatch(context, left.node, actual, expected, null));
        return null;
    }
    // The exponent of an integer is a count and that of a float is a float, so the bound has to be one or the other.
    if (operator.same(opPower) && set.first(false) !== null && set.first(true) !== null) {
        const site = syntax.span(left.node);
        reports.report(
            Finding.advised(new Advice(issueBODY03.diagnostic, "Integer", term(context, type), mixedPower), site, null),
        );
        return null;
    }
    if (right !== null && !types.kind(right.type).same(kindNever)) {
        const required = secondType(context, operator, type);
        if (!right.type.same(required)) {
            const firstSite = left.node;
            reports.report(operandMismatch(context, right.node, right.type, term(context, required), firstSite));
            return null;
        }
    }
    const domain = numeric(types.kind(type));
    if (domain === null) {
        return new OpenOperation(requested, type);
    }
    return is<WrappingOperator>(requested)
        ? NumericOperation.wrapping(requested, domain)
        : NumericOperation.select(operator, domain);
}
