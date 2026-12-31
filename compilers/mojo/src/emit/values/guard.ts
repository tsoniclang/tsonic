import { handled, disposition } from "../frame/signals.js";
import { signalCompleted } from "@program/targets/control/bodies";
import { method0, binary, reference, integer, type ExpressionId } from "../frame/expression.js";
import type { NativeGroup } from "@program/targets/control/cleanup";
import {
    Outcomes,
    Raise,
    ReturnResult,
    type Outcome,
    type Event,
    Path,
    FinalizeAt,
    type Context,
    type Pending,
} from "@program/targets/control/events";
import { type List, rowAt, rowCount } from "@platform/list";
import { reserveHome, settle } from "../expressions/places.js";
import { is, type borrow, type uint32, Error, type mut } from "@platform/core";
import { type StatementRef, sameNode, type Point } from "@core/bodies/structure";
import { Sequence } from "@core/bodies/statements";
import { FinalRoute, type Frame } from "../frame/frame.js";
import { Binding } from "../../tree/binding.js";
import { If, Assign, Variable } from "../../tree/statement.js";
import { operatorOr, operatorEqual } from "../../tree/operator.js";
import { enterCleanup } from "../cleanup/entries.js";
import { eventAt } from "../frame/events.js";
import type { Reading } from "../frame/source.js";
import { GroupedOutcome, arrive, groupTransfer, loopJump } from "../statements/exits.js";
import { movedOut, followed } from "../slots/moved.js";
import { intrinsicInt } from "../../tree/intrinsic.js";

export function preserve(
    reading: Reading,
    frame: mut<Frame>,
    arrival: FinalizeAt,
    pending: Pending,
    failure: ExpressionId | null,
): boolean {
    const route = frame.route;
    if (route === null || !sameNode(route.target, arrival.body)) {
        if (rowCount(frame.nativeRoutes) !== 0) {
            selectNative(reading, frame, arrival);
        }
        return false;
    }
    const source = pending.payload;
    if (source !== null || failure !== null) {
        const suite = reading.body.statement(arrival.body);
        if (!is<Sequence>(suite.kind)) {
            throw new Error("Expected a lexical finalizer sequence");
        }
        const enter = eventAt(reading.body, suite.kind.enter);
        const active: borrow<Context> = enter.at(arrival.context).context;
        const waiting = rowAt(active.waiting, 0).pending;
        const payload = waiting.payload;
        if (payload !== null && (failure !== null || (source !== null && payload.position !== source.position))) {
            let value = failure;
            if (failure !== null) {
                frame.failureRead = true;
            }
            if (value === null && source !== null) {
                if (pending.mode.owned() && frame.kept(source)) {
                    const home = frame.home(source);
                    value = method0(frame.link.tree, home, "take");
                } else {
                    value = frame.local(source);
                }
            }
            if (value === null) {
                throw new Error("Missing waiting value");
            }
            const type = reading.body.binding(payload).type;
            const held =
                waiting.mode.owned() && followed(frame.link.tree, value) ? movedOut(frame.link, type, value) : value;
            settle(reading, frame, payload, held);
        }
    }
    const context = integer(frame.link.tree, arrival.context + 1);
    frame.statement(new Assign(route.selector, context));
    loopJump(frame, route.boundary, false);
    return true;
}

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

function selectNative(reading: Reading, frame: mut<Frame>, arrival: FinalizeAt): void {
    for (let i: uint32 = 0; i < rowCount(frame.nativeRoutes); i += 1) {
        if (sameNode(rowAt(frame.nativeRoutes, i).target, arrival.body)) {
            const selector = rowAt(frame.nativeRoutes, i).selector;
            const context = integer(frame.link.tree, arrival.context + 1);
            frame.statement(new Assign(selector, context));
            break;
        }
    }
    const suite = reading.body.statement(arrival.body);
    if (!is<Sequence>(suite.kind)) {
        throw new Error("Expected a protected sequence at finalizer entry");
    }
    const enter = eventAt(reading.body, suite.kind.enter);
    const context: borrow<Context> = enter.at(arrival.context).context;
    if (rowCount(context.waiting) === 0) {
        return;
    }
    const active = rowAt(context.waiting, 0);
    if (rowCount(active.resume) !== 0) {
        const next = rowAt(active.resume, 0);
        if (is<FinalizeAt>(next)) {
            selectNative(reading, frame, next);
        }
    }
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
            rowAt(frame.storage, payload.position).explicitEnd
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

export function inGroup(frame: mut<Frame>, event: Event, group: NativeGroup, selector: ExpressionId): ExpressionId {
    let selected: ExpressionId | null = null;
    for (let j: uint32 = 0; j < rowCount(group.indices); j += 1) {
        const context: borrow<Context> = event.at(rowAt(group.indices, j)).context;
        const entry = rowAt(context.waiting, 0).entry;
        const index = integer(frame.link.tree, entry + 1);
        const match = binary(frame.link.tree, operatorEqual, selector, index);
        selected = selected === null ? match : binary(frame.link.tree, operatorOr, selected, match);
    }
    if (selected === null) {
        throw new Error("Empty native finalizer group");
    }

    return selected;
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
