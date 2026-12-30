import type { Reports } from "../../diagnostics/reports.js";
import type { RegionId } from "../../flow/regions.js";
import { is, move, type mut, type uint32 } from "../../platform/core.js";
import { appendRow, createList, type List, rowAt, rowCount } from "../../platform/list.js";
import { kindNever } from "../../types/domains/domains.js";
import type { TypedRows } from "../rows/body.js";
import type { DeclaredCall } from "./calls.js";
import type { Context } from "../context/context.js";
import {
    type Influence,
    influenceInside,
    influenceNone,
    influenceWhole,
    Outcome,
    Reach,
} from "../context/dependencies.js";
import { DirectCall, type ExpressionId, Read, View } from "../rows/expressions.js";
import type { Candidate } from "../inference/overloads.js";
import type { Solution } from "./solutions.js";

function storage(rows: TypedRows, id: ExpressionId): ExpressionId {
    const form = rows.expressions.at(id).meaning;
    return is<View>(form) ? form.base : id;
}

// The place whose fact gives a value its type. A `const` has the type of its initializer.
function origin(rows: TypedRows, id: ExpressionId): RegionId | null {
    let at = storage(rows, id);
    while (true) {
        const form = rows.expressions.at(at).meaning;
        const initializer = is<Read>(form) ? rows.known.initializer(form.local) : null;
        if (initializer === null) {
            return rows.places.stable(at);
        }
        at = storage(rows, initializer);
    }
}

function never(context: Context, call: DeclaredCall): boolean {
    const types = context.headers.types();
    return types.kind(types.resultType(call.target.header.signature)).same(kindNever);
}

// What a candidate does to an argument. A parameter for one arm cannot store another arm.
function effect(context: Context, rows: TypedRows, call: DeclaredCall, position: uint32, id: ExpressionId): Influence {
    const header = call.target.header;
    // The input for the remaining arguments changes none of them.
    const rest = context.bindings.restSlot(call.target.declaration);
    if (rest !== null && position >= rest) {
        return influenceNone;
    }
    const input = context.headers.types().input(header.signature, position);
    if (!input.access.mutable()) {
        return influenceNone;
    }
    const external = header.external;
    if (external !== null) {
        const write = context.headers.rules(external).parameter(position).normal;
        return write.whole() ? influenceWhole : write.changes() ? influenceInside : influenceNone;
    }
    return input.type.same(rows.expressions.at(storage(rows, id)).type) ? influenceWhole : influenceInside;
}

// One input over all candidates that return. Null for an input without a value of its own.
function reach(
    context: Context,
    rows: TypedRows,
    calls: List<DeclaredCall>,
    position: uint32,
    id: ExpressionId | null,
): Reach {
    let least: Influence | null = null;
    let most = influenceNone;
    for (let i: uint32 = 0; i < rowCount(calls); i += 1) {
        const call = rowAt(calls, i);
        if (never(context, call)) {
            continue;
        }
        const change = id === null ? influenceNone : effect(context, rows, call, position, id);
        if (least === null || least.exceeds(change)) {
            least = change;
        }
        if (change.exceeds(most)) {
            most = change;
        }
    }
    if (id === null) {
        return new Reach(null, null, influenceNone, influenceNone);
    }
    return new Reach(rows.expressions.at(id).type, origin(rows, id), least ?? influenceNone, most);
}

function receiverReach(context: Context, rows: TypedRows, calls: List<DeclaredCall>, id: ExpressionId): Reach {
    let every = true;
    let some = false;
    for (let i: uint32 = 0; i < rowCount(calls); i += 1) {
        const call = rowAt(calls, i);
        if (never(context, call)) {
            continue;
        }
        const access = call.target.header.receiver;
        if (access !== null && access.mutable()) {
            some = true;
        } else {
            every = false;
        }
    }
    const most = some ? influenceWhole : influenceNone;
    return new Reach(rows.expressions.at(id).type, origin(rows, id), every ? most : influenceNone, most);
}

// The effects of all candidates of a call in a loop. The receiver comes first.
export function note(
    context: mut<Context>,
    rows: TypedRows,
    inputs: Solution,
    calls: List<DeclaredCall>,
    selected: Candidate,
): void {
    let returns = false;
    for (let i: uint32 = 0; i < rowCount(calls); i += 1) {
        if (!never(context, rowAt(calls, i))) {
            returns = true;
        }
    }
    let stops = false;
    for (let i: uint32 = 0; i < rowCount(calls); i += 1) {
        if (never(context, rowAt(calls, i))) {
            stops = true;
        }
    }
    let list = createList<Reach>();
    const receiver = rowAt(calls, 0).receiver;
    if (receiver !== null) {
        appendRow(list, receiverReach(context, rows, calls, receiver));
    }
    for (let i: uint32 = 0; i < inputs.invocation.count(); i += 1) {
        appendRow(list, reach(context, rows, calls, i, inputs.value(i)));
    }
    const site = context.bindings.syntax().span(inputs.invocation.call);
    const requirement = selected.receiver === null ? null : selected.receiver.requirement;
    const signature = requirement === null ? null : requirement.signature;
    context.choices.note(
        inputs.invocation.node,
        site,
        new Outcome(selected.declaration, signature, move(list), returns, stops),
    );
}

function apply(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    change: Influence,
    reports: mut<Reports>,
): void {
    const site = context.bindings.syntax().span(rows.expressions.at(id).node);
    const place = storage(rows, id);
    if (change.same(influenceWhole)) {
        context.flow.exclusive(context.headers.types(), rows, place, site, reports);
    } else if (change.same(influenceInside)) {
        context.flow.contents(rows, place, site, reports);
    }
}

// Replaces what the call has done to the facts since the mark by what this run asks for.
export function bound(
    context: mut<Context>,
    rows: mut<TypedRows>,
    id: ExpressionId,
    mark: uint32,
    reports: mut<Reports>,
): void {
    const row = rows.expressions.at(id);
    const call = row.meaning;
    if (!is<DirectCall>(call)) {
        return;
    }
    const choice = context.choices.find(row.node);
    if (choice === null) {
        return;
    }
    context.flow.facts.undo(mark);
    const count = context.bindings.restSlot(call.target.declaration) === null ? call.count : call.count - 1;
    for (let i: uint32 = 0; i < count; i += 1) {
        const input = rows.argument(call.first, i);
        const change = context.choices.change(choice, i);
        apply(context, rows, input, change, reports);
    }
}
