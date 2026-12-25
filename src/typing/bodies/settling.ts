import { issueASSIGN01 } from "../../diagnostics/codes.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { andAssign, coalesceAssign } from "../../syntax/tokens/operation-roles.js";
import type { Assignment } from "../../syntax/nodes/statement.js";
import { kindMap, kindNever } from "../../types/domains/domains.js";
import { partitionAbsence } from "../../types/relations/patterns.js";
import { Destined } from "../statements/assignment.js";
import type { TypedRows } from "../rows/body.js";
import { presence } from "../choices/coalesce.js";
import { condition } from "../choices/conditions.js";
import type { Context } from "../context/context.js";
import { Element, type ExpressionId } from "../rows/expressions.js";
import { exits } from "../context/narrowing.js";
import { Request } from "../choices/operands.js";
import { rights } from "../places/places.js";
import { checkExpression } from "../expressions/spine.js";
import { Settling } from "../rows/statements.js";

const always = "The place always has a value. Write = to replace it.";
const entry = "m[k] fails if the map has no entry. Write if (!m.has(k)) m.set(k, v);";

// Whether the declared type of the place has `null`, or can have it in an instance.
function fillable(context: mut<Context>, rows: TypedRows, place: Destined, reports: mut<Reports>): boolean {
    const row = rows.expressions.at(place.id);
    const site = context.bindings.syntax().span(row.node);
    const parts = partitionAbsence(context.headers.editTypes(), row.type, reports, site);
    if (parts === null) return false;
    const types = context.headers.types();
    if (!types.kind(parts.matched).same(kindNever)) return true;
    const form = row.meaning;
    const mapped = is<Element>(form) && types.kind(rows.expressions.at(form.base).type).same(kindMap);
    const declared = rights(context, rows, row).site;
    const origin = declared === null ? null : context.bindings.syntax().span(declared);
    reports.report(Finding.hinted(issueASSIGN01, site, origin, mapped ? entry : always));
    return false;
}

// The place is evaluated once. Its value decides whether there is an assignment.
export function settle(context: mut<Context>, rows: mut<TypedRows>, node: NodeId, data: Assignment, reports: mut<Reports>): Settling | null {
    const place = Destined.open(context, rows, data.target.of(node), data.operator, reports);
    if (place === null) return null;
    const role = data.operator;
    let test: ExpressionId = place.read;
    if (role.same(coalesceAssign)) {
        if (!fillable(context, rows, place, reports)) return null;
        const present = presence(context, rows, place.read, reports);
        if (present === null) return null;
        test = present.test;
    } else if (!condition(context, rows.expressions.at(place.read), reports)) return null;
    const site = context.bindings.syntax().span(node);
    const when = role.same(andAssign);
    const fork = context.flow.split(rows, test, context.headers.editTypes(), site, reports);
    let end = exits(fork.yes.mark);
    const active = context.exits.active;
    context.exits.active = fork.enter(context.flow.facts, when) && active;
    const written = data.value.of(node);
    const type = rows.expressions.at(place.id).type;
    const value = checkExpression(context, rows, new Request(written, type, false, false), reports);
    const store = value === null ? null : place.take(context, rows, value, written, reports);
    if (context.exits.active) context.flow.collect(end, context.headers.editTypes(), site, reports);
    context.exits.active = fork.enter(context.flow.facts, !when) && active;
    if (context.exits.active) context.flow.collect(end, context.headers.editTypes(), site, reports);
    context.exits.active = end.resume(context.flow.facts);
    return store === null ? null : new Settling(test, when, store);
}
