import { IdList } from "../../base/identity/list.js";
import { chargeCandidate } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List } from "../../platform/list.js";
import { Application } from "../../signatures/headers/specialize.js";
import type { Span } from "../../source/span.js";
import { Routine } from "../../syntax/nodes/declaration.js";
import { accepts } from "../../types/relations/relations.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { Awaiting, DirectCall, type TypedExpression } from "../rows/expressions.js";
import type { Selected } from "../rows/targets.js";

// The call that gives the value, if its function has a result that is not written. An async one gives it after `await`.
function origin(context: Context, rows: TypedRows, value: TypedExpression): Selected | null {
    const waits = is<Awaiting>(value.meaning);
    const form = is<Awaiting>(value.meaning) ? rows.expressions.at(value.meaning.task).meaning : value.meaning;
    if (!is<DirectCall>(form)) {
        return null;
    }
    const id = form.target.declaration;
    if (context.headers.returnCount(id) === 0) {
        return null;
    }
    const data = context.bindings.syntax().production(context.bindings.definition(id));
    if (!is<Routine>(data)) {
        return null;
    }
    const modifier = data.modifiers.suspension;
    return (modifier !== null && modifier.waits()) === waits ? form.target : null;
}

// The `return` expressions whose type the place does not take, in the order of the source.
export function returnPlaces(
    context: mut<Context>,
    rows: TypedRows,
    value: TypedExpression,
    expected: TypeId,
    reports: mut<Reports>,
): List<Span> {
    let places = createList<Span>();
    const target = origin(context, rows, value);
    if (target === null) {
        return move(places);
    }
    const site = context.bindings.syntax().span(value.node);
    const id = target.declaration;
    const count = context.headers.returnCount(id);
    if (!reports.admitWork(chargeCandidate, count, site)) {
        return move(places);
    }
    let actuals = new IdList<TypeRow>();
    for (let slot: uint32 = 0; slot < target.actuals.count; slot += 1) {
        actuals.append(context.headers.types().argument(target.actuals, slot));
    }
    const projection = new Application(id, target.owner).bind(context.headers, actuals, site, reports);
    if (projection === null) {
        return move(places);
    }
    for (let position: uint32 = 0; position < count; position += 1) {
        const source = context.headers.returnAt(id, position);
        const type = projection.project(context.headers, source.type, site, reports);
        if (type === null) {
            return move(places);
        }
        if (accepts(context.headers.types(), expected, type, reports, site)) {
            continue;
        }
        if (reports.stopped()) {
            return move(places);
        }
        appendRow(places, context.bindings.syntax().span(source.node));
    }
    return move(places);
}
