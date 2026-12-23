import { issueLOCAL03, issueLOAN01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { spelling } from "../names/declaration.js";
import { Error, is, move, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { type AssignmentOperator, ampAssign, localLet, localUsing, minusAssign, percentAssign, pipeAssign,
    plusAssign, shiftLeftAssign, shiftRightAssign, simpleAssignment, slashAssign, starAssign, xorAssign } from "../syntax/operation-roles.js";
import { type NumericOperator, opAdd, opBitAnd, opBitOr, opBitXor, opDivide, opMultiply, opRemainder,
    opShiftLeft, opShiftRight, opSubtract, shift } from "../syntax/operators.js";
import { type Assignment, Local as Binding, type Uninitialized } from "../syntax/statement.js";
import { kindUInt32, kindVoid } from "../types/domains.js";
import { arithmeticFails } from "../types/faults.js";
import { ownedPassing, PassingMode, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { declareFunction, factAfter, settled, stored } from "./callables.js";
import { type Context, unwritten } from "./context.js";
import { Building, DirectCall, Faulty, Projection, ValueCall, View, type TypedExpression } from "./expressions.js";
import { fail } from "./exits.js";
import { Destination } from "./findings.js";
import { GuardSite } from "./guards.js";
import { Local } from "./locals.js";
import { Request } from "./operands.js";
import { arithmetic, ArithmeticRequest, shiftInRange } from "./operators.js";
import { rights, writable } from "./places.js";
import { Grant, lasting } from "./transfers.js";
import { remember, resolve } from "./static.js";
import { checkExpression, checkLock } from "./spine.js";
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

export function declare(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, data: Binding | Uninitialized,
    reports: mut<Reports>): Declaration | null {
    if (!is<Binding>(data)) {
        const annotation = data.annotation.of(node);
        if (!resolve(context, annotation, reports)) return null;
        const syntax = context.bindings.syntax();
        const name = data.name.of(node);
        const type = declaredType(context, annotation);
        if (!context.headers.loanAccess(annotation).value()) {
            reports.report(Finding.plain(issueLOAN01, syntax.span(node), null));
            return null;
        }
        const local = new Local(name, spelling(syntax, name), type, ownedPassing, true);
        return new Declaration(rows.locals.declare(node, local), null);
    }
    if (data.role.same(localUsing)) {
        const taken = checkLock(context, rows, data.value.of(node), reports);
        return taken === null ? null : new GuardSite(node, data).declare(context, rows, taken, reports);
    }
    const name = data.name.of(node);
    const source = data.value.of(node);
    const annotation = data.annotation === null ? null : data.annotation.of(node);
    if (annotation !== null && !resolve(context, annotation, reports)) return null;
    const required = annotation === null ? null : declaredType(context, annotation);
    const expression = checkExpression(context, rows, new Request(source, required, false), reports);
    if (expression === null) return null;
    const value: TypedExpression = rows.expressions.at(expression);
    if (is<Faulty>(value.meaning)) return null;
    const syntax = context.bindings.syntax();
    const type = required ?? value.type;
    if (context.headers.types().kind(type).same(kindVoid)) {
        reports.report(Finding.plain(issueLOCAL03, syntax.span(source), syntax.span(name)));
        return null;
    }
    if (required !== null && !Destination.value(required, annotation).fits(context, source, value.type, reports)) return null;
    const mode = annotation !== null ? new PassingMode(context.headers.loanAccess(annotation))
        : is<DirectCall | ValueCall>(value.meaning) ? rights(context, rows, value).content : ownedPassing;
    const grant = Grant.binding(mode, type);
    const input = grant.source(rows, expression);
    if (!grant.accepts(context, rows, rows.expressions.at(input), reports)) return null;
    if (!mode.owned() && !lasting(context, rows, input, reports)) return null;
    const mutable = data.role.same(localLet) && !mode.read();
    const holds = mutable && mode.owned() && type.same(value.type);
    if (!holds && !mode.mutable() && !settled(context, rows, input, reports)) return null;
    if (mode.mutable()) context.flow.exclusive(rows, input, syntax.span(source), reports);
    const local = new Local(name, spelling(syntax, name), type, mode, mutable);
    const id = rows.locals.declare(node, local);
    if (mutable) declareFunction(context, rows, id, expression);
    else {
        rows.known.bind(id, expression);
        if (mode.owned()) remember(context, rows, id, node, expression);
    }
    return new Declaration(id, input);
}

export function assign(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, data: Assignment,
    reports: mut<Reports>): Store | Update | null {
    const target = data.target.of(node);
    const checked = checkExpression(context, rows, new Request(target, null, false), reports);
    if (checked === null) return null;
    const view = rows.expressions.at(checked).meaning;
    const id = is<View>(view) && data.operator.same(simpleAssignment) ? view.base : checked;
    const left: TypedExpression = rows.expressions.at(id);
    if (is<Faulty>(left.meaning)) return null;
    const access = rights(context, rows, left);
    const place = left.meaning;
    const direct = is<Projection>(place) && is<Building>(rows.expressions.at(place.base).meaning);
    const operator = data.operator.same(simpleAssignment) ? null : compound(data.operator);
    const initial = direct && operator === null && (!access.writable || !access.content.owned());
    if (!initial && !writable(context, rows, left, reports)) return null;
    const expected = operator !== null && shift(operator) ? context.headers.types().existingPrimitive(kindUInt32) : left.type;
    const expression = checkExpression(context, rows, new Request(data.value.of(node), expected, false), reports);
    if (expression === null) return null;
    const value: TypedExpression = rows.expressions.at(expression);
    if (is<Faulty>(value.meaning)) return null;
    if (operator === null) {
        if (!initial && !Grant.binding(ownedPassing, left.type).accepts(context, rows, value, reports)) return null;
        if (!Destination.value(left.type, access.site).fits(context, data.value.of(node), value.type, reports)) return null;
        if (!stored(context, rows, id, expression, reports)) return null;
        const fact = factAfter(context, rows, id, expression);
        context.flow.assign(rows, id, fact, context.bindings.syntax().span(target), reports);
        return new Store(id, expression);
    }
    const selected = arithmetic(context, new ArithmeticRequest(node, operator, null, false), left, value, reports);
    if (selected === null) return null;
    const outOfRange = shiftInRange(context, selected, rows, node, expression);
    if (outOfRange !== null) {
        reports.report(move(outOfRange));
        return null;
    }
    const right = rows.known.bits(rows.expressions, expression);
    const fails = arithmeticFails(selected, null, right);
    if (fails && context.exits.active) {
        const site = context.bindings.syntax().span(node);
        rows.fail(expression);
        fail(context, site, reports);
    }
    context.flow.exclusive(rows, id, context.bindings.syntax().span(target), reports);
    return new Update(id, selected, expression, fails);
}
