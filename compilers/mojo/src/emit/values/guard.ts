import {
    type Outcome,
    type Event,
    Path,
    FinalizeAt,
    type Context,
    type Pending,
} from "@program/targets/control/events";
import { is, type borrow, type uint32, Error, type mut } from "@platform/core";
import { type StatementRef, sameNode, type Point } from "@core/bodies/structure";
import { Sequence } from "@core/bodies/statements";
import { FinalRoute, type Frame } from "../frame/frame.js";
import { Binding } from "../../tree/binding.js";
import { If, Inferred, Assign } from "../../tree/statement.js";
import { binary, reference, integer, type ExpressionId } from "../frame/expression.js";
import { operatorOr, operatorEqual } from "../../tree/operator.js";
import { enterCleanup } from "../cleanup/entries.js";
import { rowAt, rowCount } from "@platform/list";
import { eventAt } from "../frame/events.js";
import type { Reading } from "../frame/source.js";
import { arrive, loopJump } from "../statements/exits.js";
import { movedOut, followed } from "../slots/moved.js";
import { save } from "../expressions/places.js";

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
    const payload = pending.payload;
    if (payload !== null && failure !== null) {
        const type = reading.body.binding(payload).type;
        const held =
            pending.mode.owned() && followed(frame.link.tree, failure) ? movedOut(frame.link, type, failure) : failure;
        save(reading, frame, payload, held);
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
    if (!exit.reachable || !exit.resumesWaiting) {
        return null;
    }
    const groups = reading.cleanup.nativeGroups(exit);
    if (rowCount(groups) < 2) {
        return null;
    }
    const name = frame.link.tree.bindings.add(new Binding(null));
    const zero = integer(frame.link.tree, 0);
    frame.statement(new Inferred(name, zero, false));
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
        if (edge !== null && is<Path>(edge)) {
            enterCleanup(reading, frame, edge.transfer, null);
        }
        return;
    }
    const selector = rowAt(frame.nativeRoutes, count - 1).selector;
    const groups = reading.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const edge: borrow<Outcome | null> = event.at(group.representative).completed;
        if (edge === null || !is<Path>(edge)) {
            continue;
        }
        frame.begin();
        enterCleanup(reading, frame, edge.transfer, null);
        const body = frame.end();
        if (body.count === 0) {
            continue;
        }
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
        frame.statement(new If(selected, body, null));
    }
}
