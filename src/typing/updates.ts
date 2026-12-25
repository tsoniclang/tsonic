import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { Error, type ImplicitlyCopyable, is, move, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { type AssignmentOperator, ampAssign, minusAssign, percentAssign, pipeAssign, plusAssign, powerAssign, shiftLeftAssign,
    shiftRightAssign, shiftRightUnsignedAssign, slashAssign, starAssign, xorAssign } from "../syntax/operation-roles.js";
import { type NumericOperator, opAdd, opBitAnd, opBitOr, opBitXor, opDivide, opMultiply, opPower, opRemainder,
    opShiftLeft, opShiftRight, opShiftRightUnsigned, opSubtract, shift } from "../syntax/operators.js";
import { ownedPassing, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { operatorSite, OperatorUse } from "./calls.js";
import type { Context } from "./context.js";
import { fail } from "./exits.js";
import { type ExpressionId, Faulty, type TypedExpression } from "./expressions.js";
import { Destination } from "./findings.js";
import { joins, sound } from "./joining.js";
import { writtenNumber } from "./literals.js";
import { Request } from "./operands.js";
import { arithmetic, ArithmeticRequest, canFail, secondType, shiftInRange } from "./operators.js";
import { uncertain } from "./releases.js";
import { fixedInput, operatorOverloads, type Overloads } from "./overloads.js";
import { Peers } from "./peers.js";
import { checkExpression } from "./spine.js";
import { Combine, Extend, Update } from "./statements.js";
import { Grant } from "./transfers.js";

export function compound(role: AssignmentOperator): NumericOperator {
    if (role.same(plusAssign)) return opAdd;
    if (role.same(minusAssign)) return opSubtract;
    if (role.same(starAssign)) return opMultiply;
    if (role.same(slashAssign)) return opDivide;
    if (role.same(percentAssign)) return opRemainder;
    if (role.same(ampAssign)) return opBitAnd;
    if (role.same(pipeAssign)) return opBitOr;
    if (role.same(xorAssign)) return opBitXor;
    if (role.same(shiftLeftAssign)) return opShiftLeft;
    if (role.same(shiftRightAssign)) return opShiftRight;
    if (role.same(shiftRightUnsignedAssign)) return opShiftRightUnsigned;
    if (role.same(powerAssign)) return opPower;
    throw new Error("Expected a compound write");
}

// `place` was evaluated and can be written.
export class CompoundWrite implements ImplicitlyCopyable {
    private readonly node: NodeId;
    private readonly target: NodeId;
    private readonly source: NodeId;
    private readonly place: ExpressionId;
    private readonly operator: NumericOperator;

    constructor(node: NodeId, target: NodeId, source: NodeId, place: ExpressionId, operator: NumericOperator) {
        this.node = node;
        this.target = target;
        this.source = source;
        this.place = place;
        this.operator = operator;
    }

    private expected(context: Context, type: TypeId, overloads: Overloads | null, reports: mut<Reports>): TypeId | null {
        if (overloads !== null) {
            let peers = new Peers();
            return peers.inspect(context.bindings.syntax(), this.source, reports) === null ? null : fixedInput(context, overloads, 1);
        }
        const types = context.headers.types();
        return shift(this.operator) || types.numbers(type) !== null ? secondType(types, this.operator, type) : null;
    }

    check(context: mut<Context>, rows: mut<TypedRows>, reports: mut<Reports>): Update | Extend | Combine | null {
        const left: TypedExpression = rows.expressions.at(this.place);
        const known = operatorOverloads(context, this.operator, left.type, null);
        if (known !== null && writtenNumber(context.bindings.syntax(), this.source) !== null) {
            return this.declared(context, rows, known, null, reports);
        }
        const request = new Request(this.source, this.expected(context, left.type, known, reports), false,false);
        const expression = checkExpression(context, rows, request, reports);
        if (expression === null) return null;
        const value: TypedExpression = rows.expressions.at(expression);
        if (is<Faulty>(value.meaning)) return null;
        const overloads = operatorOverloads(context, this.operator, left.type, value.type);
        if (overloads !== null) return this.declared(context, rows, overloads, expression, reports);
        if (!this.operator.same(opAdd) || !joins(context, left, value)) return this.numeric(context, rows, expression, reports);
        if (!sound(context, left, value, reports)) return null;
        context.flow.exclusive(rows, this.place, context.bindings.syntax().span(this.target), reports);
        return new Extend(this.place, expression);
    }

    private numeric(context: mut<Context>, rows: mut<TypedRows>, expression: ExpressionId, reports: mut<Reports>): Update | null {
        const left: TypedExpression = rows.expressions.at(this.place);
        const value: TypedExpression = rows.expressions.at(expression);
        const request = new ArithmeticRequest(this.node, this.operator, null, false);
        const selected = arithmetic(context, request, left, value, reports);
        if (selected === null) return null;
        const outOfRange: Finding | null = shiftInRange(context, selected, rows, this.node, expression);
        if (outOfRange !== null) {
            reports.report(move(outOfRange));
            return null;
        }
        const fails = canFail(context.headers.types(), selected, null, rows.known.bits(rows.expressions, expression));
        if (fails && context.exits.active) {
            const site = context.bindings.syntax().span(this.node);
            rows.fail(expression);
            fail(context, site, reports);
        }
        context.flow.exclusive(rows, this.place, context.bindings.syntax().span(this.target), reports);
        return new Update(this.place, selected, expression, fails);
    }

    // The old value is the first input.
    private declared(context: mut<Context>, rows: mut<TypedRows>, overloads: Overloads, right: ExpressionId | null,
        reports: mut<Reports>): Combine | null {
        const use = new OperatorUse(operatorSite(this.node, false), overloads, this.place, right);
        const call = checkExpression(context, rows, use, reports);
        if (call === null) return null;
        const result: TypedExpression = rows.expressions.at(call);
        if (is<Faulty>(result.meaning)) return null;
        const type = rows.expressions.at(this.place).type;
        if (!Grant.binding(ownedPassing, type).accepts(context, rows, result, reports)) return null;
        if (!Destination.value(type, this.target).fits(context, rows, this.node, result, reports)) return null;
        context.flow.exclusive(rows, this.place, context.bindings.syntax().span(this.target), reports);
        if (uncertain(context, type)) rows.replace(this.place);
        return new Combine(this.place, call);
    }
}
