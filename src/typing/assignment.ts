import { issueLOCAL03, issueLOAN01 } from "../diagnostics/codes.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { spelling } from "../names/declaration.js";
import { Error, is, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { localLet, localUsing, simpleAssignment } from "../syntax/operation-roles.js";
import { type Assignment, Local as Binding, type Uninitialized } from "../syntax/statement.js";
import { kindVoid } from "../types/domains.js";
import { ownedPassing, PassingMode, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import { declareFunction, factAfter, settled, stored } from "./callables.js";
import type { Context } from "./context.js";
import { Building, Faulty, Projection, View, type TypedExpression } from "./expressions.js";
import { Destination } from "./findings.js";
import { GuardSite } from "./guards.js";
import { held } from "./interfaces.js";
import { Local } from "./locals.js";
import { Request } from "./operands.js";
import { mayLend, rights, writable } from "./places.js";
import { Grant, lasting } from "./transfers.js";
import { recall, remember, resolve } from "./static.js";
import { uncertain } from "./releases.js";
import { checkExpression, checkLock } from "./spine.js";
import { type Combine, Declaration, Store, type Extend, type Update } from "./statements.js";
import { compound, CompoundWrite } from "./updates.js";

function declaredType(context: Context, annotation: NodeId): TypeId {
    const type = context.headers.typeAt(annotation);
    if (type === null) throw new Error("Missing type of an annotation");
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
    const checked = checkExpression(context, rows, new Request(source, required, false,false), reports);
    if (checked === null) return null;
    const written = annotation === null ? ownedPassing : new PassingMode(context.headers.loanAccess(annotation));
    const expression = required === null ? checked : held(context, rows, Grant.binding(written, required), checked, reports);
    const value: TypedExpression = rows.expressions.at(expression);
    if (is<Faulty>(value.meaning)) return null;
    const syntax = context.bindings.syntax();
    const type = required ?? value.type;
    if (context.headers.types().kind(type).same(kindVoid)) {
        reports.report(Finding.plain(issueLOCAL03, syntax.span(source), syntax.span(name)));
        return null;
    }
    if (required !== null && !Destination.value(required, annotation).fits(context, source, value.type, reports)) return null;
    const mode = annotation === null && mayLend(value.meaning) ? rights(context, rows, value).content : written;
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
        if (mode.owned()) recall(context, rows, node, expression);
        if (mode.owned()) remember(context, rows, id, node, expression);
    }
    return new Declaration(id, input);
}

export function assign(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, data: Assignment,
    reports: mut<Reports>): Store | Update | Extend | Combine | null {
    const target = data.target.of(node);
    const checked = checkExpression(context, rows, new Request(target, null, false,false), reports);
    if (checked === null) return null;
    const view = rows.expressions.at(checked).meaning;
    const id = is<View>(view) && data.operator.same(simpleAssignment) ? view.base : checked;
    const left: TypedExpression = rows.expressions.at(id);
    if (is<Faulty>(left.meaning)) return null;
    const access = rights(context, rows, left);
    const place = left.meaning;
    const direct = is<Projection>(place) && is<Building>(rows.expressions.at(place.base).meaning);
    const simple = data.operator.same(simpleAssignment);
    const initial = direct && simple && (!access.writable || !access.content.owned());
    const allowed = initial || writable(context, rows, left, reports);
    if (reports.stopped()) return null;
    if (!simple) {
        const write = new CompoundWrite(node, target, data.value.of(node), id, compound(data.operator)).check(context, rows, reports);
        return allowed ? write : null;
    }
    const source = checkExpression(context, rows, new Request(data.value.of(node), left.type, false,false), reports);
    if (source === null) return null;
    const grant = Grant.binding(initial ? access.content : ownedPassing, left.type);
    const expression = held(context, rows, grant, source, reports);
    const value: TypedExpression = rows.expressions.at(expression);
    if (is<Faulty>(value.meaning)) return null;
    if (!initial && !grant.accepts(context, rows, value, reports)) return null;
    if (!Destination.value(left.type, access.site).fits(context, data.value.of(node), value.type, reports)) return null;
    // The value was checked in any case, so that both errors are known.
    if (!allowed || !stored(context, rows, id, expression, reports)) return null;
    if (!initial && uncertain(context, left.type)) rows.replace(id);
    const fact = factAfter(context, rows, id, expression);
    context.flow.assign(rows, id, fact, context.bindings.syntax().span(target), reports);
    return new Store(id, expression);
}
