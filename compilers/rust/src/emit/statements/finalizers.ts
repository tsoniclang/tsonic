import type { Event as SharedEvent } from "@program/targets/control/events";
import {
    type Departure,
    FinalizeAt,
    Finish,
    type ItemDelivery,
    type Outcome,
    Path,
    ReturnResult,
    Suspension,
    Use,
} from "@program/targets/control/events";
import { Error, type ImplicitlyCopyable, type borrow, is, type mut, type uint32 } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import { ReturnValue, Sequence, type StatementKind } from "@core/bodies/statements";
import type { Source } from "../frame/source.js";
import { Point, type StatementRef } from "@core/bodies/structure";
import { continues, unchanged } from "../cleanup/route.js";
import { enterCleanup } from "../cleanup/entries.js";
import { eventAt, outcomesAt, written } from "../frame/events.js";
import { rowAt, rowCount } from "@platform/list";
import { signalCompleted } from "@program/targets/control/bodies";

// What leaves a finalizer, and a return that only passes through one.
export function finalizerExit(page: Source, finalizer: StatementRef): borrow<SharedEvent, page> {
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(finalizer).kind;
    if (!is<Sequence>(node)) {
        throw new Error("Expected a selected finalizer sequence");
    }
    return eventAt(page.body, node.fallthrough);
}

// The labelled block already owns the continuation. Run only the work that
// remains on the checked completion, never the continuation a second time.
export function residual(frame: mut<Frame>, page: Source, event: SharedEvent): void {
    const outcome: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).completed;
    written(frame, page, event, signalCompleted, outcome);
    if (is<Path>(outcome)) {
        enterCleanup(frame, page, outcome.transfer, null);
    }
}

// Several ways end their own values at the end of the finalizer, and each of them goes on from there.
export function endsPerWay(page: Source, event: SharedEvent): boolean {
    if (!event.reachable) {
        return false;
    }
    const groups = page.cleanup.nativeGroups(event);
    for (let i: uint32 = 0; i < rowCount(groups); i += 1) {
        const outcome: borrow<Outcome | null> = event.at(rowAt(groups, i).representative).completed;
        if (!event.resumesWaiting && is<Path>(outcome) && !is<Point>(outcome.transfer.arrival)) {
            return false;
        }
    }
    return rowCount(groups) > 1;
}

export class FinalizedReturn implements ImplicitlyCopyable {
    readonly site: StatementRef;
    readonly entry: FinalizeAt;

    constructor(site: StatementRef, entry: FinalizeAt) {
        this.site = site;
        this.entry = entry;
    }
}

// The two return sites may use a single Rust value only when they have
// the same result representation and the same finalizer and destination.
export function throughFinalizer(
    frame: Frame,
    page: Source,
    body: StatementRef,
    finalizer: StatementRef,
): FinalizedReturn | null {
    const sequence: borrow<StatementKind<Use, Suspension, ItemDelivery>> = page.body.statement(body).kind;
    if (
        !is<Sequence>(sequence) ||
        rowCount(sequence.children) !== 1 ||
        !continues(frame, page, eventAt(page.body, sequence.enter))
    ) {
        return null;
    }
    const region = rowAt(page.cleanup.regions, sequence.scope.position);
    if (region !== null && rowCount(region.initial) !== 0) {
        return null;
    }
    const site = rowAt(sequence.children, 0);
    const statement = page.body.statement(site);
    const node: borrow<StatementKind<Use, Suspension, ItemDelivery>> = statement.kind;
    if (!is<ReturnValue<Use>>(node)) {
        return null;
    }
    const use: borrow<Use | null> = node.value;
    if (
        use === null ||
        use.save !== null ||
        !page.body.expression(use.expression).type.same(page.body.signature.result.type) ||
        !continues(frame, page, eventAt(page.body, use.observe)) ||
        !continues(frame, page, eventAt(page.body, use.handoff))
    ) {
        return null;
    }
    const install = node.install;
    if (install !== null && !continues(frame, page, eventAt(page.body, install))) {
        return null;
    }
    const event = eventAt(page.body, node.leave);
    if (!event.reachable || !continues(frame, page, event)) {
        return null;
    }
    const left: borrow<Outcome | null> = outcomesAt(page.body, event, frame.context).left;
    if (is<Path>(left)) {
        const exit: borrow<Departure> = left.transfer;
        const arrival = exit.arrival;
        if (
            is<ReturnResult>(exit.pending.reason) &&
            is<FinalizeAt>(arrival) &&
            arrival.body.position === finalizer.position &&
            rowCount(exit.continuation) === 1 &&
            is<Finish>(rowAt(exit.continuation, 0)) &&
            unchanged(page, exit)
        ) {
            return new FinalizedReturn(site, arrival);
        }
        return null;
    }
    return null;
}
