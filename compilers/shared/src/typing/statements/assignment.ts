import { staticKind, kindRecord } from "../../types/domains/domains.js";
import { issueLOAN01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { spelling } from "../../names/declarations/declaration.js";
import { hasParts } from "../../names/declarations/destructuring.js";
import { type ImplicitlyCopyable, is, move, type mut } from "../../platform/core.js";
import { slotDeref, slotIndex } from "../../syntax/tokens/operators.js";
import { implicitCopy, supportsCopy } from "../../types/relations/relations.js";
import { settles } from "../../syntax/tokens/assignment.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type AssignmentOperator, localLet, simpleAssignment } from "../../syntax/tokens/operation-roles.js";
import { type Assignment, Local as Binding, type Uninitialized } from "../../syntax/nodes/statement.js";
import { ownedPassing, PassingMode } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import { factAfter, stored } from "../closures/callables.js";
import type { Context } from "../context/context.js";
import {
    Building,
    DirectCall,
    type ExpressionId,
    Required,
    StaticRead,
    Faulty,
    Projection,
    View,
    type TypedExpression,
} from "../rows/expressions.js";
import { Destination } from "../places/findings.js";
import { held } from "../inference/interfaces.js";
import { NewName, present } from "../collections/introductions.js";
import { Local } from "../rows/locals.js";
import { Request } from "../choices/operands.js";
import { named } from "../patterns/bindings.js";
import { mayLend, rights, writable } from "../places/places.js";
import { Grant } from "../places/transfers.js";
import { resolvedType } from "../inputs/static.js";
import { uncertain } from "../branches/releases.js";
import { checkExpression, sizes } from "../expressions/spine.js";
import {
    type Combine,
    Declaration,
    type Sequence,
    assigned,
    Settling,
    Store,
    type Extend,
    type Update,
} from "../rows/statements.js";
import { projectedWrite } from "./projected.js";
import { compound, CompoundWrite } from "./updates.js";

export function declare(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    data: Binding | Uninitialized,
    reports: mut<Reports>,
): Declaration | Sequence | null {
    if (!is<Binding>(data)) {
        const annotation = data.annotation.of(node);
        sizes(context, rows, annotation, reports);
        const type = resolvedType(context, annotation, reports);
        if (type === null) {
            return null;
        }
        const syntax = context.bindings.syntax();
        const name = data.name.of(node);
        if (!context.headers.loanAccess(annotation).value()) {
            reports.report(Finding.plain(issueLOAN01, syntax.span(node), null));
            return null;
        }
        const local = new Local(name, spelling(syntax, name), type, ownedPassing, true);
        return new Declaration(rows.locals.declare(node, local), null, null);
    }
    const name = data.name.of(node);
    if (hasParts(context.bindings.syntax(), name)) {
        return named(context, rows, node, data, reports);
    }
    const source = data.value.of(node);
    const annotation = data.annotation === null ? null : data.annotation.of(node);
    if (annotation !== null) {
        sizes(context, rows, annotation, reports);
    }
    const required = annotation === null ? null : resolvedType(context, annotation, reports);
    if (annotation !== null && required === null) {
        return null;
    }
    const first = rows.expressions.count();
    const written = annotation === null ? ownedPassing : new PassingMode(context.headers.loanAccess(annotation));
    let request = new Request(source, required, false);
    request.changing = written.mutable();
    const checked = checkExpression(context, rows, move(request), reports);
    if (checked === null) {
        return null;
    }
    const expression =
        required === null ? checked : held(context, rows, Grant.binding(written, required), checked, reports);
    const value: TypedExpression = rows.expressions.at(expression);
    if (!present(context, rows, expression, name, reports)) {
        return null;
    }
    if (required !== null && !Destination.value(required, annotation).fits(context, rows, source, value, reports)) {
        return null;
    }
    let mode = written;
    const form = value.meaning;
    if (annotation === null && mayLend(form)) {
        const operator = is<DirectCall>(form) ? context.bindings.operatorMethod(form.target.declaration) : null;
        const projected =
            operator !== null &&
            (operator.slot.position === slotDeref.position || operator.slot.position === slotIndex.position);
        if (
            !projected ||
            !supportsCopy(
                context.headers.types(),
                context.observed(rows, expression),
                implicitCopy,
                reports,
                context.bindings.syntax().span(value.node),
            )
        ) {
            mode = rights(context, rows, value).content;
        }
    }
    const mutable = data.role.same(localLet) && !mode.read();
    let input = expression;
    const kind = context.headers.types().kind(value.type);
    const implicit = kind.same(kindRecord) || (!context.asked && (kind.numeric() || staticKind(kind)));
    if (
        implicit &&
        !mutable &&
        mode.owned() &&
        context.bindings.inputLocal(node) &&
        !is<StaticRead | Required>(value.meaning)
    ) {
        input = rows.expression(node, value.type, new Required(first, expression, false));
    }
    return new NewName(node, name, required ?? value.type, mode, mutable).bind(context, rows, input, reports);
}

// A place that a statement writes, before it has the new value.
export class Destined implements ImplicitlyCopyable {
    private readonly target: NodeId;
    readonly id: ExpressionId;
    // The value there, with what the tests before say about it.
    readonly read: ExpressionId;
    // The first value of a field in a constructor.
    private readonly initial: boolean;
    readonly allowed: boolean;

    private constructor(target: NodeId, id: ExpressionId, read: ExpressionId, initial: boolean, allowed: boolean) {
        this.read = read;
        this.target = target;
        this.id = id;
        this.initial = initial;
        this.allowed = allowed;
    }

    static open(
        context: mut<Context>,
        rows: mut<TypedRows>,
        target: NodeId,
        role: AssignmentOperator,
        reports: mut<Reports>,
    ): Destined | null {
        const read = checkExpression(context, rows, Request.destination(target), reports);
        if (read === null) {
            return null;
        }
        const view = rows.expressions.at(read).meaning;
        const simple = role.same(simpleAssignment);
        // A new value can be of any type of the place, whatever the tests before say.
        const id = is<View>(view) && (simple || settles(role)) ? view.base : read;
        const left: TypedExpression = rows.expressions.at(id);
        if (is<Faulty>(left.meaning)) {
            return null;
        }
        const access = rights(context, rows, left);
        const place = left.meaning;
        const direct = is<Projection>(place) && is<Building>(rows.expressions.at(place.base).meaning);
        const initial = direct && simple && (!access.writable || !access.content.owned());
        const allowed = initial || writable(context, rows, left, reports);
        return reports.stopped() ? null : new Destined(target, id, read, initial, allowed);
    }

    // `written` is where the value stands in the source.
    take(
        context: mut<Context>,
        rows: mut<TypedRows>,
        source: ExpressionId,
        written: NodeId,
        reports: mut<Reports>,
    ): Store | null {
        const left: TypedExpression = rows.expressions.at(this.id);
        const access = rights(context, rows, left);
        const grant = Grant.binding(this.initial ? access.content : ownedPassing, left.type);
        const expression = held(context, rows, grant, source, reports);
        const value: TypedExpression = rows.expressions.at(expression);
        if (is<Faulty>(value.meaning)) {
            return null;
        }
        // A place that cannot be written needs no value of its own.
        if (this.allowed && !this.initial && !grant.accepts(context, rows, expression, reports)) {
            return null;
        }
        if (!Destination.value(left.type, access.site).fits(context, rows, written, value, reports)) {
            return null;
        }
        // The value was checked in any case, so that both errors are known.
        if (!this.allowed || !stored(context, rows, this.id, expression, reports)) {
            return null;
        }
        if (!this.initial && uncertain(context, left.type)) {
            rows.replace(this.id);
        }
        const view = context.flow.current(context.headers.types(), rows, this.id);
        const fact = factAfter(context, rows, this.id, expression);
        const state = fact === null ? null : context.headers.editTypes().bounds.identify(fact);
        context.flow.assign(rows, this.id, state, context.bindings.syntax().span(this.target), reports);
        return new Store(this.id, expression, view);
    }
}

export class WriteSite implements ImplicitlyCopyable {
    readonly node: NodeId;
    private readonly acknowledged: boolean;

    constructor(source: NodeId, acknowledged: NodeId | null) {
        this.node = acknowledged ?? source;
        this.acknowledged = acknowledged !== null;
    }

    check(
        context: mut<Context>,
        rows: mut<TypedRows>,
        data: Assignment | Settling,
        reports: mut<Reports>,
    ): Store | Settling | Update | Extend | Combine | Sequence | null {
        const action: Store | Settling | Update | Extend | Combine | null = is<Settling>(data)
            ? data
            : assign(context, rows, this.node, data, reports);
        if (action === null) {
            return null;
        }
        if (this.acknowledged) {
            rows.acknowledge(assigned(action));
        }
        return projectedWrite(context, rows, this.node, action, reports);
    }
}

function assign(
    context: mut<Context>,
    rows: mut<TypedRows>,
    node: NodeId,
    data: Assignment,
    reports: mut<Reports>,
): Store | Update | Extend | Combine | null {
    const target = data.target.of(node);
    const simple = data.operator.same(simpleAssignment);
    const place = Destined.open(context, rows, target, data.operator, reports);
    if (place === null) {
        return null;
    }
    if (!simple) {
        const write = new CompoundWrite(node, target, data.value.of(node), place.id, compound(data.operator)).check(
            context,
            rows,
            reports,
        );
        return place.allowed ? write : null;
    }
    const type = rows.expressions.at(place.id).type;
    const written = data.value.of(node);
    const source = checkExpression(context, rows, new Request(written, type, false), reports);
    return source === null ? null : place.take(context, rows, source, written, reports);
}

// Writes a value that is there already.
export function store(
    context: mut<Context>,
    rows: mut<TypedRows>,
    target: NodeId,
    source: ExpressionId,
    reports: mut<Reports>,
): Store | null {
    const place = Destined.open(context, rows, target, simpleAssignment, reports);
    const written = rows.expressions.at(source).node;
    return place === null ? null : place.take(context, rows, source, written, reports);
}
