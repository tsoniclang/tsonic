import { AppendRange, type Construct, type Interpolate, Read } from "@core/bodies/expressions";
import type { ExpressionKind } from "@core/bodies/expressions";
import { BindingRef, type ExpressionRef, type StatementRef } from "@core/bodies/structure";
import { Store, type StatementKind } from "@core/bodies/statements";
import { Action, Arrive, Install, StepRef } from "@program/targets/control/cleanup";
import type { EntryKey, ItemDelivery, Suspension, Use } from "@program/targets/control/events";
import type { Invocation } from "@program/targets/control/bodies";
import { kindString } from "@types/domains/domains";
import { rowAt, rowCount } from "@platform/list";
import { Child, type Expression, Reference, Syntax, TextCall } from "../../tree/expression.js";
import { Evaluate } from "../../tree/statement.js";
import { eventAt } from "../frame/events.js";
import { type Frame, Growing } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { joinText } from "./text.js";

// What this store may extend. Shared names the store where the old content is read.
export function growing(source: Source, id: StatementRef, node: Store<Use>): Growing {
    const previous = node.previous;
    const old = previous !== null && eventAt(source.body, previous.old).giveTo !== null ? previous.saved : null;
    const at = eventAt(source.body, node.replace);
    const groups = source.cleanup.nativeGroups(at);
    let plain = at.reachable;
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const replacement = at.at(rowAt(groups, i).representative).replacement;
        plain = plain && (replacement === null || onlyInstalls(source, replacement));
    }
    return new Growing(id, old, plain);
}

// Whether a replacement has nothing to end before the new value goes into its place.
export function onlyInstalls(source: Source, replacement: EntryKey): boolean {
    const entry = rowAt(source.cleanup.entries, replacement.position);
    const start = entry.start;
    if (
        !is<StepRef>(start) ||
        !is<Arrive>(entry.success) ||
        rowCount(entry.sample) !== 0 ||
        rowCount(entry.changes) !== 0
    ) {
        return false;
    }
    const step = rowAt(rowAt(source.cleanup.generals, start.plan.position).steps, start.position);
    return (
        is<Action>(step) &&
        is<Install>(step.work) &&
        step.success === null &&
        step.failure === null &&
        rowCount(step.before) === 0
    );
}

// A text value never changes. Extending a copy of its range uses the free tail of the same buffer.
export function growsText(frame: Frame, source: Source, node: Interpolate<Use>): boolean {
    if (rowCount(node.parts) < 2) {
        return false;
    }
    const first: borrow<Use> = rowAt(node.parts, 0);
    if (eventAt(source.body, first.observe).giveTo !== null) {
        return true;
    }
    return readsOld(frame, source, first);
}

function readsOld(frame: Frame, source: Source, first: Use): boolean {
    const store = frame.growing;
    const old = store === null ? null : store.old;
    const read: borrow<ExpressionKind<Use, Invocation, Suspension>> = source.body.expression(first.expression).kind;
    return old !== null && is<Read>(read) && is<BindingRef>(read.root) && read.root.position === old.position;
}

export function growText(frame: mut<Frame>, source: Source, node: Interpolate<Use>, values: uint32[]): uint32 {
    // The saved old text of a compound store is a copy of its own, so it needs no second name.
    const first: borrow<Expression> = frame.routine.expressions[values[0]];
    const own = readsOld(frame, source, rowAt(node.parts, 0)) && is<Reference>(first) && !first.constant;
    const text = own ? values[0] : frame.keep(values[0]);
    const last = source.body.expression(rowAt(node.parts, 1).expression).type;
    const single = values.len() === 2 && source.program.types.kind(last).same(kindString);
    const suffix = single ? values[1] : joinText(frame, source, node, values, 1);
    let call = new TextCall("Extend");
    call.arguments.push(new Child(text));
    call.arguments.push(new Child(suffix));
    const extended = frame.add(move(call));
    frame.emit(new Evaluate(extended));
    return text;
}

// Whether the store of this list can add the items after the leading spread to the list that is already in its place.
export function growsList(frame: Frame, source: Source, id: ExpressionRef, node: Construct<Use>): boolean {
    if (rowCount(node.parts) === 0) {
        return false;
    }
    const first = rowAt(node.parts, 0);
    if (!is<AppendRange<Use>>(first)) {
        return false;
    }
    const store = frame.growing;
    const grant = eventAt(source.body, first.install).giveTo;
    if (store === null || grant === null || !first.whole || !store.plain || grant.position !== store.store.position) {
        return false;
    }
    const row: borrow<StatementKind<Use, Suspension, ItemDelivery>> = source.body.statement(store.store).kind;
    const list = source.body.binding(node.receiver).type;
    return (
        is<Store<Use>>(row) &&
        row.value.expression.position === id.position &&
        frame.type.listForm !== "array" &&
        frame.type.listForm !== "slice" &&
        source.body.expression(row.place.expression).type.same(list) &&
        source.body.expression(first.source.expression).type.same(list) &&
        !source.layout.shapes.selected.facts.hasDuty(list)
    );
}

// The items after the leading spread are complete here, so the old list grows without a failure.
export function growList(frame: mut<Frame>, place: uint32, items: uint32): void {
    const managed = frame.routine.expressionTypes[place].listForm === "list";
    const append = frame.add(
        managed
            ? new Syntax(["ListOps.AppendOwned(", ", 0U, ", ")"], [place, items])
            : new Syntax(["", ".AppendOwned(0U, ", ")"], [place, items]),
    );
    frame.emit(new Evaluate(append));
}
