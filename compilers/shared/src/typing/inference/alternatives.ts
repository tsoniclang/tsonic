import { IdList } from "../../base/identity/list.js";
import type { Reports } from "../../diagnostics/reports.js";
import { is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import { appendRow, createList, popRow, rowCount } from "../../platform/list.js";
import type { Span } from "../../source/span.js";
import type { Types } from "../../types/formation/formation.js";
import { accepts } from "../../types/relations/relations.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { Choice, type ExpressionId, Shown, type TypedExpression, Undecided } from "../rows/expressions.js";
import { converts, shown } from "./interfaces.js";
import type { Grant } from "../places/transfers.js";

// The arm that takes the other one. Null if a choice of both has the type of its destination.
export function common(types: Types, first: TypeId, second: TypeId, reports: mut<Reports>, site: Span): TypeId | null {
    if (accepts(types, first, second, reports, site)) {
        return first;
    }
    return accepts(types, second, first, reports, site) ? second : null;
}

// The first arm that the parameter does not take, or the value itself if it is no choice. Null if the parameter takes all.
export function misfit(
    context: mut<Context>,
    rows: TypedRows,
    to: TypeId,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId | null {
    let pending = new IdList<TypedExpression>();
    pending.append(id);
    while (pending.count() !== 0) {
        const at = pending.pop();
        const value: TypedExpression = rows.expressions.at(at);
        const form = value.meaning;
        const site = context.bindings.syntax().span(value.node);
        const open = is<Undecided>(form);
        if (!open && accepts(context.headers.types(), to, value.type, reports, site)) {
            continue;
        }
        const subject = context.observed(rows, at);
        if (!open && converts(context, to, subject, value.node, reports)) {
            continue;
        }
        if (reports.stopped() || !is<Choice | Undecided>(form)) {
            return at;
        }
        pending.append(is<Choice>(form) ? form.no : form.no);
        pending.append(is<Choice>(form) ? form.yes : form.yes);
    }
    return null;
}

// Whether some part goes behind an interface here.
export function hides(rows: TypedRows, id: ExpressionId): boolean {
    let pending = new IdList<TypedExpression>();
    pending.append(id);
    while (pending.count() !== 0) {
        const form = rows.expressions.at(pending.pop()).meaning;
        if (is<Shown>(form)) {
            return true;
        }
        if (!is<Choice>(form)) {
            continue;
        }
        pending.append(form.no);
        pending.append(form.yes);
    }
    return false;
}

// Both arms of this choice are installed.
class Rejoin implements ImplicitlyCopyable {
    readonly choice: ExpressionId;

    constructor(choice: ExpressionId) {
        this.choice = choice;
    }
}

// The argument as a parameter holds it that takes all its arms.
export function installed(
    context: mut<Context>,
    rows: mut<TypedRows>,
    grant: Grant,
    id: ExpressionId,
    reports: mut<Reports>,
): ExpressionId {
    const to = grant.type;
    let pending = createList<ExpressionId | Rejoin>();
    let done = new IdList<TypedExpression>();
    appendRow<ExpressionId | Rejoin>(pending, id);
    while (rowCount(pending) !== 0) {
        const next = popRow(pending);
        const at = is<Rejoin>(next) ? next.choice : next;
        const value: TypedExpression = rows.expressions.at(at);
        const form = value.meaning;
        const site = context.bindings.syntax().span(value.node);
        if (is<Rejoin>(next)) {
            if (!is<Choice | Undecided>(form)) {
                continue;
            }
            const no = done.pop();
            const yes = done.pop();
            const first = rows.expressions.at(yes).type;
            const second = rows.expressions.at(no).type;
            const type = common(context.headers.types(), first, second, reports, site) ?? to;
            const test = is<Choice>(form) ? form.test : form.test;
            const result = rows.expression(value.node, type, new Choice(test, yes, no));
            if (rows.changes(at)) {
                rows.change(result);
            }
            done.append(result);
            continue;
        }
        const open = is<Undecided>(form);
        const whole = open ? at : shown(context, rows, grant, at, reports);
        const held = !open && (!whole.same(at) || accepts(context.headers.types(), to, value.type, reports, site));
        if (held || !is<Choice | Undecided>(form)) {
            done.append(whole);
            continue;
        }
        appendRow<ExpressionId | Rejoin>(pending, new Rejoin(at));
        appendRow<ExpressionId | Rejoin>(pending, is<Choice>(form) ? form.no : form.no);
        appendRow<ExpressionId | Rejoin>(pending, is<Choice>(form) ? form.yes : form.yes);
    }
    return done.pop();
}
