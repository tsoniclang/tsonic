import { signalCompleted, impossibleSignal, nativeSignal } from "@program/targets/control/bodies";
import { Sequence } from "@core/bodies/statements";
import type { StatementKind } from "@core/bodies/statements";
import { Point } from "@core/bodies/structure";
import type { ScopeRef, StatementRef } from "@core/bodies/structure";
import { Error, is } from "@platform/core";
import type { borrow, mut, uint32 } from "@platform/core";
import { appendRow, rowAt, rowCount } from "@platform/list";
import { AsyncSequence, SequenceBody, Task } from "@program/targets/control/bodies";
import { Arrive, EndValue, Ordered, OrderedStart } from "@program/targets/control/cleanup";
import type { GeneralRef } from "@program/targets/control/cleanup";
import {
    BreakTo,
    CatchAt,
    Closing,
    ContinueAt,
    ContinueHere,
    FinalizeAt,
    Finish,
    Impossible,
    Normal,
    Path,
    Raise,
    ReturnResult,
    Suspension,
} from "@program/targets/control/events";
import type {
    Arrival,
    Departure,
    EntryKey,
    Event,
    ItemDelivery,
    Outcome,
    Pending,
    Use,
} from "@program/targets/control/events";
import { eventAt, outcomesAt, returningReceiver } from "../frame/events.js";
import { FinalizerRoute } from "../frame/frame.js";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import {
    CatchError,
    Finish as Complete,
    Pause,
    Resume,
    Return,
    exitLoop,
    nextIteration,
} from "../../tree/statement.js";

export function directFinish(page: Source, exit: Departure): boolean {
    return is<Finish>(exit.arrival) && rowCount(exit.continuation) === 0 && unchanged(page, exit);
}

export function unchanged(page: Source, exit: Departure): boolean {
    return is<Arrive>(page.cleanup.first(exit.entry));
}

export function arrive(
    frame: mut<Frame>,
    page: Source,
    arrival: Arrival,
    pending: Pending,
    result: ExpressionId | null,
): void {
    const reason = pending.reason;
    if (is<CatchAt>(arrival)) {
        const error = arrival.error;
        const target = frame.handler(arrival.handler.position, error);
        frame.catches(arrival.handler.position);
        frame.statement(new CatchError(target));
        return;
    }
    if (is<FinalizeAt>(arrival)) {
        throw new Error("Missing Rust finalizer continuation");
    }
    if (is<BreakTo>(reason)) {
        frame.statement(exitLoop(reason.loop.position));
        return;
    }
    if (is<ContinueAt>(reason)) {
        frame.statement(nextIteration(reason.loop.position));
        return;
    }
    if (is<Point>(arrival)) {
        return;
    }
    const payload = pending.payload;
    const error = is<Raise>(reason) || (is<Closing>(reason) && payload !== null);
    const value = error ? null : result !== null || payload === null ? result : frame.local(payload);
    const form = page.body.form;
    if (is<SequenceBody | AsyncSequence | Task>(form)) {
        frame.statement(new Complete(value, error, is<Closing>(reason)));
        return;
    }
    if (is<ReturnResult | Raise | Closing>(reason) || is<Finish>(arrival)) {
        frame.statement(new Return(value, !error && page.body.signature.fails, error));
    }
}

export function finishInterval(frame: mut<Frame>, page: Source, exit: Departure, result: ExpressionId | null): void {
    if (is<FinalizeAt>(exit.arrival)) {
        continueAt(frame, page, exit, exit.arrival, 0);
    } else {
        arrive(frame, page, exit.arrival, exit.pending, result);
    }
}

function continueAt(frame: mut<Frame>, page: Source, exit: Departure, arrival: Arrival, next: uint32): void {
    if (!is<FinalizeAt>(arrival)) {
        arrive(frame, page, arrival, exit.pending, null);
        return;
    }
    const label = arrival.body.position;
    const source = exit.pending.payload;
    const reason = exit.pending.reason;
    const failed = is<Raise>(reason) || (is<Closing>(reason) && source !== null);
    const payload =
        is<ReturnResult>(reason) && source !== null && !returningReceiver(page.body, exit.pending)
            ? frame.name(source)
            : null;
    for (let i = frame.firstRoute; i < rowCount(frame.routes); i += 1) {
        const earlier = rowAt(frame.routes, i);
        if (earlier.entry.body.position === label && earlier.entry.context === arrival.context) {
            frame.statement(new Pause(label, i, failed, payload));
            return;
        }
    }
    frame.begin();
    if (next < rowCount(exit.continuation) && everCompletes(page, arrival.body)) {
        continueAt(frame, page, exit, rowAt(exit.continuation, next), next + 1);
    }
    const continuation = frame.end();
    const index = rowCount(frame.routes);
    const resume = new Resume(index, continuation, failed, payload);
    const last = next + 1 === rowCount(exit.continuation) ? rowAt(exit.continuation, next) : null;
    const after = is<Normal>(exit.pending.reason) && is<Point>(last) ? last : null;
    appendRow(frame.routes, new FinalizerRoute(arrival, resume, after, is<Raise>(reason) && is<Finish>(last)));
    frame.statement(new Pause(label, index, failed, payload));
}

export function lastEnd(page: Source, scope: ScopeRef, first: EntryKey, closing: boolean): boolean {
    const key = page.cleanup.first(first);
    if (is<Arrive>(key)) {
        return false;
    }
    const entry = rowAt(page.cleanup.entries, key.position);
    if (rowCount(entry.changes) !== 0 || rowCount(entry.sample) !== 0 || entry.install !== null) {
        return false;
    }
    const start = entry.start;
    const next = entry.success;
    const selectedScope = entry.scope;
    if (
        !is<OrderedStart>(start) ||
        !is<Arrive>(next) ||
        selectedScope === null ||
        selectedScope.position !== scope.position ||
        selectedScope.owner.serial !== scope.owner.serial
    ) {
        return false;
    }
    const region = rowAt(page.cleanup.regions, scope.position);
    if (region === null) {
        return false;
    }
    const order: borrow<Ordered | GeneralRef> = region.form;
    if (!is<Ordered>(order) || start.index + 1 !== rowCount(order.ends)) {
        return false;
    }
    const action = rowAt(order.ends, start.index);
    const failed: borrow<Departure | null> = entry.onFailure;
    return (
        action.fails &&
        action.condition === null &&
        rowCount(action.before) === 0 &&
        is<EndValue>(action.work) &&
        failed !== null &&
        (closing
            ? is<Closing>(failed.pending.reason) && failed.pending.payload !== null
            : is<Raise>(failed.pending.reason)) &&
        directFinish(page, failed)
    );
}

// Whether the text after the event is reached without other work, on each way that leads here.
export function continues(frame: Frame, page: Source, event: Event): boolean {
    if (!event.reachable) {
        return true;
    }
    if (!frame.insideFinalizer) {
        return goesOn(page, outcomesAt(page.body, event, frame.context).completed);
    }
    const groups = page.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        if (!goesOn(page, event.at(rowAt(groups, i).representative).completed)) {
            return false;
        }
    }
    return true;
}

function goesOn(page: Source, outcome: Outcome | null): boolean {
    return !is<Path>(outcome) || (is<Point>(outcome.transfer.arrival) && unchanged(page, outcome.transfer));
}

// Records an event after which every way goes on with the next text.
export function passes(frame: mut<Frame>, page: Source, event: Event): void {
    const groups = page.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const group = rowAt(groups, i);
        const outcome: borrow<Outcome | null> = event.at(group.representative).completed;
        if (outcome !== null) {
            frame.emission.handle(
                event,
                group,
                signalCompleted,
                is<Impossible>(outcome) ? impossibleSignal : nativeSignal,
            );
        }
    }
}

// A finalizer that always leaves on its own way has no continuation in any context.
function everCompletes(page: Source, id: StatementRef): boolean {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    return !is<Sequence>(node) || eventAt(page.body, node.fallthrough).reachable;
}

export function completes(frame: Frame, page: Source, id: StatementRef): boolean {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(id).kind;
    if (!is<Sequence>(node)) {
        return true;
    }
    if (!everCompletes(page, id)) {
        return false;
    }
    const event = eventAt(page.body, node.fallthrough);
    if (event.resumesWaiting) {
        return true;
    }
    const normal: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).completed;
    return is<ContinueHere>(normal) || (is<Path>(normal) && is<Point>(normal.transfer.arrival));
}

export function excludesMiss(frame: Frame, page: Source, at: Point | null): boolean {
    if (at === null) {
        return false;
    }
    const event = eventAt(page.body, at);
    return event.reachable && is<Impossible>(outcomesAt(page.body, event, frame.context).no);
}
