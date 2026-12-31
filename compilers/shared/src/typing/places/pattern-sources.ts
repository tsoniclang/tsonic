import { IdList } from "../../base/identity/list.js";
import { issueFIELD02, issuePATTERN01, issuePATTERN03 } from "../../diagnostics/codes.js";
import { chargePublication } from "../../diagnostics/dimensions.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type DeclarationId, spelling } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type borrow, is, type mut, type uint32 } from "../../platform/core.js";
import { rowCount } from "../../platform/list.js";
import { ClassHeader, FieldHeader } from "../../signatures/types/publication.js";
import { Field } from "../../syntax/nodes/declaration.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { externalClass } from "../../syntax/nodes/production.js";
import { hasElements, kindApplication, kindNominal, kindRecord, kindVariable } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import {
    Building,
    Choice,
    Element,
    type ExpressionId,
    ModuleRead,
    Present,
    Projection,
    Read,
    Shown,
    type TypedExpression,
    View,
} from "../rows/expressions.js";
import { term } from "./findings.js";
import { lacks } from "./missing.js";
import { mayLend, rights } from "./places.js";

// Whether the value stands in a place that exists, on every way that gives it. Otherwise it is new, and its parts have no owner yet.
export function lends(context: Context, rows: TypedRows, id: ExpressionId): boolean {
    let pending = new IdList<TypedExpression>();
    pending.append(id);
    while (pending.count() !== 0) {
        const value = rows.expressions.at(pending.pop());
        const form = value.meaning;
        if (is<Choice>(form)) {
            pending.append(form.no);
            pending.append(form.yes);
        } else if (is<Present>(form)) {
            if (form.temporary) {
                return false;
            }
            pending.append(form.source);
        } else if (is<Shown>(form)) {
            pending.append(form.source);
        } else if (mayLend(form)) {
            if (rights(context, rows, value).content.owned()) {
                return false;
            }
        } else if (!is<Read | ModuleRead | Building | Projection | Element | View>(form)) {
            return false;
        }
    }
    return true;
}

// Whether each read of the expression names the same place and evaluates nothing.
export function stands(rows: TypedRows, id: ExpressionId): boolean {
    let current = id;
    while (true) {
        const form = rows.expressions.at(current).meaning;
        if (is<Read | ModuleRead>(form)) {
            return true;
        }
        if (is<Projection>(form)) {
            current = form.base;
        } else if (is<View>(form)) {
            current = form.base;
        } else if (is<Element>(form)) {
            if (form.known === null || form.bound !== null) {
                return false;
            }
            current = form.base;
        } else {
            return false;
        }
    }
}

// Whether a pattern with names or with positions can have parts of this type.
export function divisible(context: Context, type: TypeId, named: boolean): boolean {
    const types = context.headers.types();
    const kind = types.kind(type);
    if (!named) {
        return hasElements(kind);
    }
    if (!kind.same(kindVariable) && !kind.same(kindApplication)) {
        return kind.same(kindNominal) || kind.same(kindRecord);
    }
    return rowCount(types.bounds.conditions(context.declared(type))) !== 0;
}

export function refuseParts(
    context: Context,
    pattern: NodeId,
    named: boolean,
    row: TypedExpression,
    reports: mut<Reports>,
): void {
    const syntax = context.bindings.syntax();
    const actual = term(context, row.type);
    reports.report(
        Finding.difference(
            issuePATTERN01,
            syntax.span(pattern),
            syntax.span(row.node),
            named ? "Record" : "Array",
            actual,
        ),
    );
}

// The number of fields of a class or a record, also of the private ones.
export function fieldCount(context: Context, type: TypeId): uint32 {
    const types = context.headers.types();
    if (types.kind(type).same(kindRecord)) {
        return types.recordNames(type).count;
    }
    return context.bindings.fieldCount(types.nominalOwner(type));
}

export function fieldType(
    context: mut<Context>,
    type: TypeId,
    position: uint32,
    site: NodeId,
    reports: mut<Reports>,
): TypeId | null {
    const types = context.headers.types();
    if (types.kind(type).same(kindRecord)) {
        return types.argument(type, position);
    }
    const field = context.bindings.fieldAt(types.nominalOwner(type), position);
    const span = context.bindings.syntax().span(site);
    return context.headers.resolveComponent(context.bindings, type, field, span, reports);
}

function restricted(bindings: Bindings, field: DeclarationId): boolean {
    const data = bindings.syntax().production(bindings.definition(field));
    return is<Field>(data) && data.restricted;
}

// The name of a field that a rest can have. Null for a private one.
export function publicName(context: Context, type: TypeId, position: uint32): string | null {
    const types = context.headers.types();
    if (types.kind(type).same(kindRecord)) {
        return types.fieldName(type, position);
    }
    const bindings: borrow<Bindings> = context.bindings;
    const field = bindings.fieldAt(types.nominalOwner(type), position);
    return restricted(bindings, field) ? null : spelling(bindings.syntax(), bindings.nameNode(field));
}

// A pattern takes public fields only, also inside of the class.
export function accessibleField(context: Context, type: TypeId, name: NodeId, reports: mut<Reports>): boolean {
    const types = context.headers.types();
    if (!types.kind(type).same(kindNominal)) {
        return true;
    }
    const bindings: borrow<Bindings> = context.bindings;
    const field = bindings.instanceMember(types.nominalOwner(type), name);
    if (field === null || !restricted(bindings, field)) {
        return true;
    }
    const syntax = bindings.syntax();
    reports.report(Finding.plain(issueFIELD02, syntax.span(name), syntax.span(bindings.nameNode(field))));
    return false;
}

// The position of the field that the pattern names. Null after a finding.
export function fieldPlace(context: Context, type: TypeId, name: NodeId, reports: mut<Reports>): uint32 | null {
    const types = context.headers.types();
    const bindings: borrow<Bindings> = context.bindings;
    const syntax = bindings.syntax();
    const record = types.kind(type).same(kindRecord);
    if (record) {
        const position = types.fieldPosition(type, spelling(syntax, name));
        if (position !== null) {
            return position;
        }
    } else {
        const owner = types.nominalOwner(type);
        const field = bindings.instanceMember(owner, name);
        if (field !== null && is<Field>(syntax.production(bindings.definition(field)))) {
            return accessibleField(context, type, name, reports) ? bindings.fieldPosition(owner, field) : null;
        }
    }
    const related = record ? null : syntax.span(bindings.nameNode(types.nominalOwner(type)));
    reports.report(lacks(context, type, name, related));
    return null;
}

// What forbids to take an object of the class apart: the class itself, a hook, or a field with a loan.
function obstacle(context: Context, owner: DeclarationId): DeclarationId | null {
    const bindings: borrow<Bindings> = context.bindings;
    const header = context.headers.at(owner);
    const data = bindings.syntax().production(bindings.definition(owner));
    if (!is<ClassHeader>(header) || header.rule !== null || externalClass(data)) {
        return owner;
    }
    if (bindings.hasReferenceDecorator(owner) || context.headers.requiresFinish(owner)) {
        return owner;
    }
    const hook = context.headers.dropHook(owner);
    if (hook !== null) {
        return hook;
    }
    for (let position: uint32 = 0; position < bindings.fieldCount(owner); position += 1) {
        const field = bindings.fieldAt(owner, position);
        const row = context.headers.at(field);
        if (is<FieldHeader>(row) && !row.access.value()) {
            return field;
        }
    }
    return null;
}

// Whether the parts of a new value of this type can go to different owners.
export function separable(context: Context, type: TypeId, site: NodeId, reports: mut<Reports>): boolean {
    const types = context.headers.types();
    const kind = types.kind(type);
    if (kind.same(kindRecord) || hasElements(kind)) {
        return true;
    }
    const syntax = context.bindings.syntax();
    const owner = kind.same(kindNominal) ? types.nominalOwner(type) : null;
    if (
        owner !== null &&
        !reports.admitWork(chargePublication, context.bindings.fieldCount(owner), syntax.span(site))
    ) {
        return false;
    }
    const reason = owner === null ? null : obstacle(context, owner);
    if (owner !== null && reason === null) {
        return true;
    }
    const related = reason === null ? null : syntax.span(context.bindings.nameNode(reason));
    reports.report(Finding.plain(issuePATTERN03, syntax.span(site), related));
    return false;
}
