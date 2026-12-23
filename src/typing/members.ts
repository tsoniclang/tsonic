import { issueBODY05, issueDROP02, issueFIELD02, issueFIELD04, issueLINK10 } from "../diagnostics/codes.js";
import { chargeCandidate } from "../diagnostics/dimensions.js";
import { Finding } from "../diagnostics/finding.js";
import type { Reports } from "../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../names/declaration.js";
import type { Bindings } from "../names/scopes.js";
import { is, type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../platform/core.js";
import { FieldHeader } from "../signatures/publication.js";
import { Constructor, Field, Routine } from "../syntax/declaration.js";
import type { NodeId } from "../syntax/node.js";
import { kindInterface, kindNominal, kindVariable } from "../types/domains.js";
import { PassingMode, type TypeId } from "../types/type-rows.js";
import type { TypedRows } from "./body.js";
import type { Context } from "./context.js";
import { type ExpressionId, Faulty, Projection, Rights, type TypedExpression, View } from "./expressions.js";
import { leftOutMember } from "./overloads.js";
import { rights } from "./places.js";
import { hasPayload, operationOf, payload } from "./resources.js";

// `name` is where the declaration is used.
export function accessible(context: Context, id: DeclarationId, owner: DeclarationId, name: NodeId, reports: mut<Reports>): boolean {
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const declaration = syntax.production(bindings.definition(id));
    const restricted = is<Field>(declaration) ? declaration.restricted : is<Constructor>(declaration) ? declaration.restricted
        : is<Routine>(declaration) && declaration.modifiers.restricted;
    const parent = bindings.parent(context.declaration);
    if (!restricted || (parent !== null && parent.same(owner))) return true;
    reports.report(Finding.plain(issueFIELD02, syntax.span(name), syntax.span(bindings.nameNode(id))));
    return false;
}

export function member(context: Context, owner: DeclarationId | null, name: NodeId, shared: boolean,
    reports: mut<Reports>): DeclarationId | null {
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const id = owner === null ? null : shared ? bindings.staticMember(owner, name) : bindings.instanceMember(owner, name);
    if (id === null || owner === null) {
        const text = spelling(syntax, name);
        const missing = owner === null ? null : leftOutMember(bindings, owner, text);
        if (missing !== null) {
            const omission = syntax.items.omission(missing);
            reports.report(Finding.unavailable(issueLINK10, syntax.span(name), omission.name, omission.reason));
            return null;
        }
        const related = owner === null ? null : syntax.span(bindings.nameNode(owner));
        reports.report(Finding.plain(issueFIELD04, syntax.span(name), related));
        return null;
    }
    const related = syntax.span(bindings.nameNode(id));
    if (bindings.hasDropDecorator(id)) {
        reports.report(Finding.plain(issueDROP02, syntax.span(name), related));
        return null;
    }
    return accessible(context, id, owner, name, reports) ? id : null;
}

export function instanceMember(context: Context, type: TypeId, name: NodeId, reports: mut<Reports>): DeclarationId | null {
    const types = context.headers.types();
    if (types.kind(type).same(kindVariable)) {
        const count = context.headers.claimCount(type);
        if (!reports.admitWork(chargeCandidate, count, context.bindings.syntax().span(name))) return null;
        for (let i: uint32 = 0; i < count; i += 1) {
            const claim = context.headers.claim(type, i);
            const required = context.bindings.instanceMember(claim.environment.owner, name);
            if (required !== null) return required;
        }
    }
    const kind = types.kind(type);
    const owner = kind.same(kindNominal) || kind.same(kindInterface) ? types.nominalOwner(type) : null;
    return member(context, owner, name, false, reports);
}

export class SelectField implements ImplicitlyCopyable {
    readonly node: NodeId;
    readonly name: NodeId;

    constructor(node: NodeId, name: NodeId) {
        this.node = node;
        this.name = name;
    }

    select(context: mut<Context>, rows: mut<TypedRows>, base: ExpressionId, reports: mut<Reports>): ExpressionId | null {
        const value: TypedExpression = rows.expressions.at(base);
        if (is<Faulty>(value.meaning)) return null;
        const written = spelling(context.bindings.syntax(), this.name);
        const types = context.headers.types();
        if (hasPayload(types, value.type, written)) return payload(context, rows, this.node, this.name, base);
        if (operationOf(types, value.type, written) !== null) {
            const site = context.bindings.syntax().span(this.name);
            reports.report(Finding.expected(issueBODY05, site, null, "Callable"));
            return null;
        }
        const field = instanceMember(context, value.type, this.name, reports);
        if (field === null) return null;
        const bindings: borrow<Bindings> = context.bindings;
        const syntax = bindings.syntax();
        const site = bindings.nameNode(field);
        const declaration = syntax.production(bindings.definition(field));
        const header = context.headers.at(field);
        if (!is<FieldHeader>(header) || !is<Field>(declaration)) {
            reports.report(Finding.expected(issueBODY05, syntax.span(this.name), syntax.span(site), "Callable"));
            return null;
        }
        const type = context.headers.resolveComponent(value.type, field, syntax.span(site), reports);
        if (type === null) return null;
        const whole = rights(context, rows, value);
        const form = value.meaning;
        // A union has one state. A part of its payload cannot leave a hole.
        const inside = is<View>(form) && form.payload;
        const parent = inside ? new Rights(whole.site, whole.content, whole.writable, false) : whole;
        const access = parent.project(site, new PassingMode(header.access), declaration.frozen);
        const slot = bindings.fieldPosition(header.owner, field);
        return rows.expression(this.node, type, new Projection(base, field, slot, access));
    }
}
