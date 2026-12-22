import { issueACCESS01, issueFIELD06, issueLOCAL01, issueLOCAL02, issueLOCAL03, issueLOAN01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { spelling } from "../names/declaration.js";
import { LocalValue, ParameterValue } from "../names/symbol.js";
import { Error, is, move, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { type AssignmentOperator, ampAssign, localLet, localUsing, minusAssign, percentAssign, pipeAssign,
    plusAssign, shiftLeftAssign, shiftRightAssign, simpleAssignment, slashAssign, starAssign,
    xorAssign } from "../syntax/operation-roles.js";
import { type NumericOperator, opAdd, opBitAnd, opBitOr, opBitXor, opDivide, opMultiply, opRemainder, opShiftLeft,
    opShiftRight, opSubtract, shift } from "../syntax/operators.js";
import { Identifier } from "../syntax/production.js";
import { type Assignment, Local as Binding, type Uninitialized } from "../syntax/statement.js";
import { kindUInt32, kindVoid } from "../types/domains.js";
import { ownedPassing, PassingMode, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { ungroup } from "./calls.js";
import { type Context, unwritten } from "./context.js";
import { DirectCall, Faulty, Read, TypedExpression } from "./expressions.js";
import { Destination } from "./findings.js";
import { Local, type LocalId } from "./locals.js";
import { Request } from "./operands.js";
import { arithmetic, ArithmeticRequest, shiftInRange } from "./operators.js";
import { rights } from "./places.js";
import { Grant } from "./transfers.js";
import { checkExpression } from "./spine.js";
import { Declaration, Store, Update } from "./statements.js";

function compound(role: AssignmentOperator): NumericOperator {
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
    throw new Error("Expected a compound write");
}

function declaredType(context: Context, annotation: NodeId): TypeId {
    const type = context.headers.typeAt(annotation);
    if (type === null) return unwritten(annotation);
    return type;
}

export function declare(context: Context, rows: mut<TypedRows>, node: NodeId, data: Binding | Uninitialized,
    reports: mut<Reports>): Declaration | null {
    const syntax = context.bindings.syntax();
    if (!is<Binding>(data)) {
        const name = data.name.of(node);
        const annotation = data.annotation.of(node);
        const type = declaredType(context, annotation);
        if (!context.headers.loanAccess(annotation).value()) {
            reports.report(Finding.plain(issueLOAN01, syntax.span(node), null));
            return null;
        }
        const local = new Local(name, spelling(syntax, name), type, ownedPassing, true);
        return new Declaration(rows.locals.declare(node, local), null);
    }
    if (data.role.same(localUsing)) return unwritten(node);
    const name = data.name.of(node);
    const source = data.value.of(node);
    const annotation = data.annotation === null ? null : data.annotation.of(node);
    const required = annotation === null ? null : declaredType(context, annotation);
    const expression = checkExpression(context, rows, new Request(source, required, false), reports);
    if (expression === null) return null;
    const value: TypedExpression = rows.expressions.at(expression);
    if (is<Faulty>(value.meaning)) return null;
    const type = required ?? value.type;
    if (context.headers.types().kind(type).same(kindVoid)) {
        reports.report(Finding.plain(issueLOCAL03, syntax.span(source), syntax.span(name)));
        return null;
    }
    if (required !== null && !Destination.value(required, annotation).fits(context, source, value.type, reports)) return null;
    const mode = annotation !== null ? new PassingMode(context.headers.loanAccess(annotation))
        : is<DirectCall>(value.meaning) ? rights(context, rows, value).content : ownedPassing;
    if (!new Grant(mode, type, null).accepts(context, rows, value, reports)) return null;
    const mutable = data.role.same(localLet) && !mode.read();
    const local = new Local(name, spelling(syntax, name), type, mode, mutable);
    const id = rows.locals.declare(node, local);
    if (!mutable) rows.known.bind(id, expression);
    return new Declaration(id, expression);
}

function writable(context: Context, rows: TypedRows, node: NodeId, reports: mut<Reports>): LocalId | null {
    const syntax = context.bindings.syntax();
    const name = ungroup(syntax, node);
    if (!is<Identifier>(syntax.production(name))) return unwritten(name);
    const value = context.bindings.requireValue(name, reports);
    if (value === null) return null;
    if (!is<LocalValue>(value) && !is<ParameterValue>(value)) {
        reports.report(Finding.plain(issueFIELD06, syntax.span(name), null));
        return null;
    }
    const id = rows.locals.resolve(value);
    if (id === null) {
        const related = is<LocalValue>(value) ? syntax.span(syntax.child(value.site, 0)) : null;
        reports.report(Finding.plain(issueLOCAL01, syntax.span(name), related));
        return null;
    }
    const local = rows.locals.at(id);
    if (local.mutable) return id;
    const code = is<LocalValue>(value) ? issueLOCAL02 : issueACCESS01;
    reports.report(Finding.plain(code, syntax.span(name), syntax.span(local.site)));
    return null;
}

export function assign(context: Context, rows: mut<TypedRows>, node: NodeId, data: Assignment,
    reports: mut<Reports>): Store | Update | null {
    const target = data.target.of(node);
    const id = writable(context, rows, target, reports);
    if (id === null) return null;
    const local = rows.locals.at(id);
    const operator = data.operator.same(simpleAssignment) ? null : compound(data.operator);
    const expected = operator !== null && shift(operator) ? context.headers.types().existingPrimitive(kindUInt32) : local.type;
    const expression = checkExpression(context, rows, new Request(data.value.of(node), expected, false), reports);
    if (expression === null) return null;
    const value: TypedExpression = rows.expressions.at(expression);
    if (is<Faulty>(value.meaning)) return null;
    if (operator === null) {
        if (!Destination.value(local.type, local.site).fits(context, data.value.of(node), value.type, reports)) return null;
        return new Store(id, expression);
    }
    const left = new TypedExpression(target, local.type, new Read(id));
    const selected = arithmetic(context, new ArithmeticRequest(operator, null, false), left, value, reports);
    if (selected === null) return null;
    const outOfRange = shiftInRange(context, selected, rows, node, expression);
    if (outOfRange !== null) {
        reports.report(move(outOfRange));
        return null;
    }
    return new Update(target, id, selected, expression);
}
