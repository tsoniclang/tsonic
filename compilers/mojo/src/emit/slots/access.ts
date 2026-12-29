import type { Id } from "@base/identity/id";
import { Edge, wayClosed, wayCompleted, wayLeft } from "@core/bodies/edge";
import { type Use, usePut, type Verified } from "@core/bodies/verified";
import { FirstStore, Next, Possible, Replace, type StartId, Suspend } from "@core/bodies/release";
import type { OperationId } from "@core/operations/operation";
import type { Place } from "@core/storage/place";
import type { Slot, SlotId } from "@core/storage/slot";
import { is, type uint32 } from "@platform/core";

// Index operands have their own uses. A write to a part also needs its base.
export function readSlot(code: Verified, use: Use): SlotId | null {
    const subject = use.subject;
    if (is<Id<Place>>(subject)) {
        const place = code.body.place(subject);
        const root = place.root;
        if (use.action.same(usePut) && place.steps.count === 0) {
            return null;
        }
        return is<Id<Slot>>(root) ? root : null;
    }
    if (use.action.same(usePut)) {
        return null;
    }
    return is<Id<Slot>>(subject) ? subject : null;
}

// Only a direct successor shared by every successful arrival allows a fused expression.
export function following(code: Verified, id: OperationId): OperationId | null {
    const starts = code.starts(id);
    let next: OperationId | null = null;
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const key = code.at(starts, i);
        const site = code.start(key).site;
        if (!is<Edge>(site) || !site.way.same(wayCompleted)) {
            continue;
        }
        const answer = code.answer(key);
        if (!is<Possible>(answer)) {
            continue;
        }
        const route = code.route(answer.route);
        const to = route.to;
        if (!is<Next>(to) || route.first !== null) {
            return null;
        }
        if (next !== null && !next.same(to.operation)) {
            return null;
        }
        next = to.operation;
    }
    return next;
}

export function pauses(code: Verified, id: OperationId): boolean {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const key = code.at(starts, i);
        if (is<Suspend>(code.start(key).site) && is<Possible>(code.answer(key))) {
            return true;
        }
    }
    return false;
}

// A conditional replacement cannot be a Mojo variable declaration.
export function occupied(code: Verified, id: OperationId): boolean {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const key = code.at(starts, i);
        if (!is<Replace>(code.start(key).site) || !is<Possible>(code.answer(key))) {
            continue;
        }
        if (!is<FirstStore>(code.replaced(key))) {
            return true;
        }
    }
    return false;
}

// On the closed edge the loop already owns this child through head.inner.
export function outstanding(code: Verified, close: StartId): SlotId | null {
    const site = code.start(close).site;
    if (!is<Edge>(site) || !site.way.same(wayClosed)) {
        return null;
    }
    const starts = code.starts(site.operation);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const start = code.at(starts, i);
        if (!is<Suspend>(code.start(start).site) || !is<Possible>(code.answer(start))) {
            continue;
        }
        const frame = code.frame(start);
        if (frame.close.same(close)) {
            return frame.outstanding;
        }
    }
    return null;
}

// A normal jump inside an entry group cannot consume closing state.
export function leavesClosing(code: Verified, id: OperationId): boolean {
    const starts = code.starts(id);
    for (let i: uint32 = 0; i < starts.count; i += 1) {
        const key = code.at(starts, i);
        const start = code.start(key);
        const site = start.site;
        if (start.closing !== null && is<Edge>(site) && site.way.same(wayLeft) && is<Possible>(code.answer(key))) {
            return true;
        }
    }
    return false;
}
