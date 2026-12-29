import { BindingRef } from "@core/bodies/structure";
import { type Departure, Closing, Finish } from "@program/targets/control/events";
import {
    StepRef,
    Action,
    EndValue,
    type Work,
    type End,
    Arrive,
    NoWork,
    OrderedStart,
    Ordered,
    type GeneralRef,
} from "@program/targets/control/cleanup";
import { End as EndCall, CloseResult } from "../../tree/statement.js";
import { location } from "../expressions/places.js";
import { directFinish } from "../statements/exits.js";
import type { Source } from "../frame/source.js";
import type { borrow } from "@platform/core";
import type { Outcome } from "@program/targets/control/events";
import { rowAt, rowCount } from "@platform/list";
import { is, type uint32 } from "@platform/core";
import { Path } from "@program/targets/control/events";
import { Offer } from "../../tree/statement.js";
import { eventAt, outcomesAt } from "../frame/events.js";
import { depart } from "../statements/exits.js";

import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { Suspension, Resumption } from "@program/targets/control/events";

export function closeUnopened(frame: mut<Frame>, page: Source, initial: Suspension): void {
    for (let i: uint32 = 0; i < rowCount(initial.cases); i += 1) {
        const active = rowAt(initial.cases, i);
        if (active.context === frame.context) {
            frame.begin();
            closePaused(frame, page, initial, active);
            const closed = frame.end();
            frame.statement(new Offer(null, 0, closed));
            return;
        }
    }
}

export function closePaused(frame: mut<Frame>, page: Source, wait: Suspension, active: Resumption): void {
    const event = eventAt(page.body, wait.pending);
    const outcome: borrow<Outcome | null> = outcomesAt(event, active.context).closed;
    if (is<Path>(outcome)) {
        if (!forwardClose(frame, page, outcome.transfer, active)) {
            depart(frame, page, outcome.transfer, null, active.outstanding);
        }
    }
}

// A closed child has already been consumed. Preserve the delivered
// Result when success and failure only report that Result to the closer.
function forwardClose(frame: mut<Frame>, page: Source, transfer: Departure, active: Resumption): boolean {
    const child = active.outstanding;
    if (
        child === null ||
        !is<Closing>(transfer.pending.reason) ||
        transfer.pending.payload !== null ||
        !is<Finish>(transfer.arrival) ||
        rowCount(transfer.continuation) !== 0 ||
        rowCount(transfer.changes) !== 0
    ) {
        return false;
    }
    const first = rowAt(page.cleanup.entries, transfer.entry.position);
    const start = first.start;
    if (!is<StepRef>(start) || rowCount(first.changes) !== 0 || rowCount(first.sample) !== 0) {
        return false;
    }
    const action = rowAt(rowAt(page.cleanup.generals, start.plan.position).steps, start.position);
    if (!is<Action>(action) || action.success !== null || rowCount(action.before) !== 0) {
        return false;
    }
    const end: borrow<Work> = action.work;
    if (!is<EndValue>(end) || rowCount(end.value.path) !== 0) {
        return false;
    }
    const root = end.value.root;
    if (!is<BindingRef>(root) || root.position !== child.position || root.owner.serial !== child.owner.serial) {
        return false;
    }
    const failure: borrow<Departure | null> = action.failure;
    if (failure !== null && !reportsClose(page, failure)) {
        return false;
    }
    let next = first.success;
    for (let i: uint32 = 0; i < rowCount(page.cleanup.entries); i += 1) {
        if (is<Arrive>(next)) {
            frame.statement(new CloseResult(null, false));
            return true;
        }
        const entry = rowAt(page.cleanup.entries, next.position);
        if (rowCount(entry.changes) !== 0 || rowCount(entry.sample) !== 0) {
            return false;
        }
        const suffix = entry.start;
        if (is<NoWork>(suffix)) {
            next = entry.success;
            continue;
        }
        const scope = entry.scope;
        if (failure !== null || !is<OrderedStart>(suffix) || scope === null || !is<Arrive>(entry.success)) {
            return false;
        }
        const region = rowAt(page.cleanup.regions, scope.position);
        if (region === null) {
            return false;
        }
        const order: borrow<Ordered | GeneralRef> = region.form;
        if (!is<Ordered>(order) || suffix.index + 1 !== rowCount(order.ends)) {
            return false;
        }
        const last = rowAt(order.ends, suffix.index);
        const failed: borrow<Departure | null> = entry.onFailure;
        const work: borrow<End> = last.work;
        if (
            !is<EndValue>(work) ||
            !last.fails ||
            last.condition !== null ||
            rowCount(last.before) !== 0 ||
            failed === null ||
            !reportsClose(page, failed)
        ) {
            return false;
        }
        frame.statement(new EndCall(null, null, false));
        const value = location(frame, page, work.value);
        frame.statement(new CloseResult(value, page.layout.releaseExecutor(work.type) !== null));
        return true;
    }
    return false;
}

function reportsClose(page: Source, departure: Departure): boolean {
    return (
        is<Closing>(departure.pending.reason) &&
        departure.pending.payload !== null &&
        rowCount(departure.continuation) === 0 &&
        directFinish(page, departure)
    );
}
