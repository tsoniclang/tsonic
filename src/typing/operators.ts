import { issueNUM04 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import type { NumericDomain } from "../names/standard.js";
import { is, type ImplicitlyCopyable, type mut } from "../platform/core.js";
import { type BinaryOperator, binaryAdd, binarySubtract, binaryMultiply, binaryDivide, binaryRemainder, binaryBitAnd,
    binaryBitOr, binaryBitXor, binaryShiftLeft, binaryShiftRight, binaryLess, binaryLessEqual, binaryGreater,
    binaryGreaterEqual, type UnaryOperator, unaryPlus, unaryMinus, unaryComplement } from "../syntax/operation-roles.js";
import { comparison, integerOnly, type NumericOperator, opAdd, opBitAnd, opBitOr, opBitXor, opComplement,
    opDivide, opGreater, opGreaterEqual, opLess, opLessEqual, opMultiply, opNegate, opPositive, opRemainder,
    opShiftLeft, opShiftRight, opSubtract, shift } from "../syntax/operators.js";
import { floating, Kind, kindNever, kindUInt32, numeric } from "../types/domains.js";
import { widthOf } from "../types/numbers.js";
import { NumericOperation, policy, type Relation, relationGreater, relationGreaterEqual, relationLess,
    relationLessEqual } from "../types/operators.js";
import { typeName } from "../types/type-names.js";
import type { NodeId } from "../syntax/node.js";
import { Scalar } from "../types/value.js";
import type { Context, Expectation } from "./context.js";
import type { TypedRows } from "./body.js";
import type { ExpressionId, TypedExpression } from "./expressions.js";
import { invalidOperand } from "./findings.js";

export function binaryOperator(operator: BinaryOperator): NumericOperator | null {
    if (operator.same(binaryAdd)) return opAdd;
    if (operator.same(binarySubtract)) return opSubtract;
    if (operator.same(binaryMultiply)) return opMultiply;
    if (operator.same(binaryDivide)) return opDivide;
    if (operator.same(binaryRemainder)) return opRemainder;
    if (operator.same(binaryBitAnd)) return opBitAnd;
    if (operator.same(binaryBitOr)) return opBitOr;
    if (operator.same(binaryBitXor)) return opBitXor;
    if (operator.same(binaryShiftLeft)) return opShiftLeft;
    if (operator.same(binaryShiftRight)) return opShiftRight;
    if (operator.same(binaryLess)) return opLess;
    if (operator.same(binaryLessEqual)) return opLessEqual;
    if (operator.same(binaryGreater)) return opGreater;
    if (operator.same(binaryGreaterEqual)) return opGreaterEqual;
    return null;
}

export function unaryOperator(operator: UnaryOperator): NumericOperator | null {
    if (operator.same(unaryPlus)) return opPositive;
    if (operator.same(unaryMinus)) return opNegate;
    if (operator.same(unaryComplement)) return opComplement;
    return null;
}

export function orderedRelation(operator: NumericOperator): Relation | null {
    if (operator.same(opLess)) return relationLess;
    if (operator.same(opLessEqual)) return relationLessEqual;
    if (operator.same(opGreater)) return relationGreater;
    if (operator.same(opGreaterEqual)) return relationGreaterEqual;
    return null;
}

export class ArithmeticRequest implements ImplicitlyCopyable {
    readonly operator: NumericOperator;
    readonly expected: Expectation;
    readonly checked: boolean;

    constructor(operator: NumericOperator, expected: Expectation, checked: boolean) {
        this.operator = operator;
        this.expected = expected;
        this.checked = checked;
    }
}

export function shiftInRange(context: Context, operation: NumericOperation, rows: TypedRows, site: NodeId,
    right: ExpressionId): Finding | null {
    if (!shift(operation.operator)) return null;
    const count = rows.known.value(rows.expressions, right);
    if (!is<Scalar>(count)) return null;
    const width = widthOf(operation.domain);
    if (count.bits.low < width) return null;
    const syntax = context.bindings.syntax();
    return Finding.difference(issueNUM04, syntax.span(syntax.child(site, 1)), syntax.span(syntax.child(site, 0)),
        width - 1, count.bits.low);
}

export function arithmetic(context: Context, request: ArithmeticRequest, left: TypedExpression,
    right: TypedExpression | null, reports: mut<Reports>): NumericOperation | null {
    const types = context.headers.types();
    const first = types.kind(left.type);
    const operator = request.operator;
    let domain = numeric(first);
    if (first.same(kindNever)) {
        if (right !== null && !shift(operator)) domain = numeric(types.kind(right.type));
        const expected = request.expected;
        if (domain === null && expected !== null && !comparison(operator)) domain = numeric(types.kind(expected));
    }
    if (domain === null || (integerOnly(operator) && floating(domain))) {
        return invalidOperand(context, left, integerOnly(operator) ? "Integer" : "Numeric", null, reports);
    }
    if (right !== null && !types.kind(right.type).same(kindNever)) {
        const required = shift(operator) ? kindUInt32 : new Kind(domain);
        if (!types.kind(right.type).same(required)) {
            return invalidOperand(context, right, typeName(required), left.node, reports);
        }
    }
    return new NumericOperation(operator, domain, policy(operator, domain, request.checked));
}
