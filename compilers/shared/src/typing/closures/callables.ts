import { issueARROW02 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { LocalValue } from "../../names/declarations/symbol.js";
import { is, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { kindCallable } from "../../types/domains/domains.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import {
    ArrowValue,
    Choice,
    DirectCall,
    Element,
    type ExpressionId,
    Projection,
    Read,
    Transfer,
    ValueCall,
} from "../rows/expressions.js";
import { Destination } from "../places/findings.js";
import type { LocalId } from "../rows/locals.js";
import { rights } from "../places/places.js";
import { Grant } from "../places/transfers.js";

export function isFunction(context: Context, type: TypeId): boolean {
    return context.headers.types().kind(type).same(kindCallable);
}

// Only a `let` local with exactly a function type can hold a function that changes what it captured.
function holder(context: Context, rows: TypedRows, id: LocalId): boolean {
    const local = rows.locals.at(id);
    return local.mutable && local.content.owned() && !rows.locals.isParameter(id) && isFunction(context, local.type);
}

// A fact with the type of the local itself says that a call of its current value only reads.
export function onlyReads(context: Context, rows: TypedRows, id: LocalId): boolean {
    if (!holder(context, rows, id)) {
        return false;
    }
    const place = rows.places.local(id);
    return place !== null && context.flow.facts.get(place) !== null;
}

export function startReader(context: mut<Context>, rows: mut<TypedRows>, id: LocalId): void {
    const type = rows.locals.at(id).type;
    const place = rows.places.regions.root(id.position + 1);
    context.flow.facts.set(place, context.headers.editTypes().bounds.identify(type));
}

// A new local of this body starts with what its initializer is.
export function declareFunction(context: mut<Context>, rows: mut<TypedRows>, id: LocalId, value: ExpressionId): void {
    if (holder(context, rows, id) && !rows.changes(value)) {
        startReader(context, rows, id);
    }
}

// The value has left the place. What is not there cannot change a capture, so a later use is only missing its value.
export function emptied(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    site: Span,
    reports: mut<Reports>,
): void {
    context.flow.invalidate(rows, id, site, reports);
    const place = rows.expressions.at(id).meaning;
    if (is<Read>(place) && holder(context, rows, place.local)) {
        startReader(context, rows, place.local);
    }
}

// Remembers whether a call of the function at this place can change a capture.
export function noteFunction(context: Context, rows: mut<TypedRows>, id: ExpressionId): ExpressionId {
    const value = rows.expressions.at(id);
    if (!isFunction(context, value.type)) {
        return id;
    }
    const form = value.meaning;
    if (is<Read>(form) && holder(context, rows, form.local)) {
        if (!onlyReads(context, rows, form.local)) {
            rows.change(id);
        }
    } else if (
        is<Read | Projection | Element | DirectCall | ValueCall>(form) &&
        rights(context, rows, value).content.mutable()
    ) {
        rows.change(id);
    }
    return id;
}

// The arm of a choice that can change a capture, or the expression itself.
function changing(rows: TypedRows, id: ExpressionId): ExpressionId {
    let current = id;
    while (true) {
        const form = rows.expressions.at(current).meaning;
        if (!is<Choice>(form)) {
            return current;
        }
        current = rows.changes(form.yes) ? form.yes : form.no;
    }
}

// The arrow, or the declaration of the local that holds it.
function origin(context: Context, rows: TypedRows, id: ExpressionId): NodeId {
    let current = id;
    while (true) {
        const value = rows.expressions.at(current);
        const form = value.meaning;
        if (is<Transfer>(form)) {
            current = form.operand;
        } else if (is<Choice>(form)) {
            current = changing(rows, current);
        } else if (is<ArrowValue>(form)) {
            return form.arrow;
        } else {
            if (!is<Read>(form) || !rows.locals.at(form.local).content.owned()) {
                return value.node;
            }
            const name = context.bindings.value(value.node);
            return is<LocalValue>(name) ? name.site : rows.locals.at(form.local).site;
        }
    }
}

// The type of the destination does not say that a call changes a capture. So such a function cannot go there.
export function settled(context: Context, rows: TypedRows, id: ExpressionId, reports: mut<Reports>): boolean {
    if (!rows.changes(id)) {
        return true;
    }
    const syntax = context.bindings.syntax();
    const arm = changing(rows, id);
    const site = syntax.span(rows.expressions.at(arm).node);
    reports.report(Finding.plain(issueARROW02, site, syntax.span(origin(context, rows, arm))));
    return false;
}

// Whether the place can hold the function.
export function stored(
    context: Context,
    rows: TypedRows,
    target: ExpressionId,
    value: ExpressionId,
    reports: mut<Reports>,
): boolean {
    const place = rows.expressions.at(target).meaning;
    if (is<Read>(place) && holder(context, rows, place.local) && rows.locals.outside(place.local) === null) {
        return true;
    }
    return settled(context, rows, value, reports);
}

// Null means that the place has every arm of its type, or a function that can change a capture.
export function factAfter(context: Context, rows: TypedRows, target: ExpressionId, value: ExpressionId): TypeId | null {
    const row = rows.expressions.at(target);
    const type = rows.expressions.at(value).type;
    if (!type.same(row.type)) {
        return type;
    }
    const place = row.meaning;
    return is<Read>(place) && holder(context, rows, place.local) && !rows.changes(value) ? type : null;
}

// A call of a function value. Its parameters have no place in a source.
export class FunctionValue implements ImplicitlyCopyable {
    readonly callee: ExpressionId;
    readonly type: TypeId;

    constructor(callee: ExpressionId, type: TypeId) {
        this.callee = callee;
        this.type = type;
    }

    input(context: Context, position: uint32): Destination {
        const input = context.headers.types().input(this.type, position);
        return Destination.builtIn(input.type).passing(input.access);
    }

    grant(context: Context, position: uint32): Grant {
        const input = context.headers.types().input(this.type, position);
        return Grant.argument(input.access, input.type, null);
    }
}
