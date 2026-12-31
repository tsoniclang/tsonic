import { Sequence } from "@core/bodies/statements";
import { sameNode } from "@core/bodies/structure";
import type { StatementRef, Point } from "@core/bodies/structure";
import { is, Error } from "@platform/core";
import type { borrow, uint32, mut } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import type { List } from "@platform/list";
import { signalCompleted } from "@program/targets/control/bodies";
import { Outcomes, Raise, ReturnResult, Path } from "@program/targets/control/events";
import type { Outcome, Event, Context } from "@program/targets/control/events";
import { enterCleanup, groupTransfer } from "../cleanup/entries.js";
import { GroupedOutcome, arrive } from "../cleanup/route.js";
import { reserveHome } from "../expressions/places.js";
import { eventAt } from "../frame/events.js";
import { binary, reference, integer } from "../frame/expression.js";
import type { ExpressionId } from "../frame/expression.js";
import { FinalRoute } from "../frame/frame.js";
import type { Frame } from "../frame/frame.js";
import { handled, disposition } from "../frame/signals.js";
import type { Reading } from "../frame/source.js";
import { Binding } from "../../tree/binding.js";
import { intrinsicInt } from "../../tree/intrinsic.js";
import { operatorEqual } from "../../tree/operator.js";
import { If, Variable } from "../../tree/statement.js";

export function restore(reading: Reading, frame: mut<Frame>, enter: Point, index: uint32): void {
    const event = eventAt(reading.body, enter);
    const context: borrow<Context> = event.at(index).context;
    if (rowCount(context.waiting) === 0) {
        throw new Error("No waiting transfer at the selected finalizer");
    }
    const active = rowAt(context.waiting, 0);
    if (rowCount(active.resume) === 0) {
        throw new Error("Missing finalizer destination");
    }
    arrive(reading, frame, rowAt(active.resume, 0), active.pending, null);
}

export function nativeSelector(
    reading: Reading,
    frame: mut<Frame>,
    boundary: StatementRef,
    target: StatementRef,
): FinalRoute | null {
    const suite = reading.body.statement(target);
    if (!is<Sequence>(suite.kind)) {
        throw new Error("Expected a lexical finalizer sequence");
    }
    const exit = eventAt(reading.body, suite.kind.fallthrough);
    if (!exit.reachable) {
        return null;
    }
    const groups = reading.cleanup.nativeGroups(exit);
    if (rowCount(groups) < 2) {
        return null;
    }
    const name = frame.link.tree.bindings.add(new Binding(null));
    // Every way into the finalizer writes the number of its group before it goes.
    const type = frame.link.plain(intrinsicInt);
    frame.statement(new Variable(name, type, null));
    const selector = reference(frame.link.tree, name);
    return new FinalRoute(target, boundary, selector);
}

export function finishWaiting(reading: Reading, frame: mut<Frame>, id: StatementRef, event: Event): void {
    const count = rowCount(frame.nativeRoutes);
    if (count === 0 || !sameNode(rowAt(frame.nativeRoutes, count - 1).target, id)) {
        const edge: borrow<Outcome | null> = event.at(frame.contextAt(event)).completed;
        if (edge !== null) {
            handled(reading, frame, event, signalCompleted, disposition(edge));
        }
        if (edge !== null && is<Path>(edge)) {
            enterCleanup(reading, frame, edge.transfer, null, null);
        }
        return;
    }
    groupTransfer(reading, frame, event, new GroupedOutcome(signalCompleted, null, event.resumesWaiting));
}

export function holdsResult(reading: Reading, frame: Frame, target: StatementRef): boolean {
    const suite = reading.body.statement(target);
    if (!is<Sequence>(suite.kind)) {
        throw new Error("Expected a lexical finalizer sequence");
    }
    const enter = eventAt(reading.body, suite.kind.enter);
    const rows: borrow<Outcomes | List<Outcomes>> = enter.outcomes;
    const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
    for (let i: uint32 = 0; i < count; i += 1) {
        const context: borrow<Context> = enter.at(i).context;
        if (rowCount(context.waiting) === 0) {
            continue;
        }
        const pending = rowAt(context.waiting, 0).pending;
        const payload = pending.payload;
        if (
            payload !== null &&
            is<ReturnResult>(pending.reason) &&
            (count > 1 || rowCount(context.waiting) > 1 || rowAt(frame.storage, payload.position).explicitEnd)
        ) {
            return true;
        }
    }
    return false;
}

// Whether nothing follows this finalizer, because it returns, throws or jumps on every way.
export function alwaysLeaves(reading: Reading, target: StatementRef): boolean {
    const suite = reading.body.statement(target);
    return is<Sequence>(suite.kind) && !eventAt(reading.body, suite.kind.fallthrough).reachable;
}

// Whether a return, or a failure, of the protected body waits for this finalizer.
export function waitsFor(reading: Reading, target: StatementRef, returned: boolean): boolean {
    const suite = reading.body.statement(target);
    if (!is<Sequence>(suite.kind)) {
        throw new Error("Expected a lexical finalizer sequence");
    }
    const enter = eventAt(reading.body, suite.kind.enter);
    const rows: borrow<Outcomes | List<Outcomes>> = enter.outcomes;
    const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
    for (let i: uint32 = 0; i < count; i += 1) {
        const context: borrow<Context> = enter.at(i).context;
        if (rowCount(context.waiting) === 0) {
            continue;
        }
        const reason = rowAt(context.waiting, 0).pending.reason;
        if (returned ? is<ReturnResult>(reason) : is<Raise>(reason)) {
            return true;
        }
    }
    return false;
}

export function reserveWaiting(frame: mut<Frame>, event: Event): void {
    const rows: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
    for (let i: uint32 = 0; i < count; i += 1) {
        const context: borrow<Context> = event.at(i).context;
        if (rowCount(context.waiting) === 0) {
            continue;
        }
        const payload = rowAt(context.waiting, 0).pending.payload;
        if (payload !== null) {
            reserveHome(frame, payload);
        }
    }
}

export function restoreSelected(reading: Reading, frame: mut<Frame>, enter: Event, selector: ExpressionId): void {
    const rows: borrow<Outcomes | List<Outcomes>> = enter.outcomes;
    const count: uint32 = is<Outcomes>(rows) ? 1 : rowCount(rows);
    for (let i: uint32 = 0; i < count; i += 1) {
        frame.begin();
        restore(reading, frame, enter.point, i);
        const action = frame.end();
        if (action.count === 0) {
            continue;
        }
        const index = integer(frame.link.tree, i + 1);
        const selected = binary(frame.link.tree, operatorEqual, selector, index);
        frame.statement(new If(selected, action, null));
    }
}
