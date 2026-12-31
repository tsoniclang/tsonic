import { Uint32Vector } from "@base/identity/uint32-vector";
import { BindingRef, type ScopeRef, Enter, Point, samePoint } from "@core/bodies/structure";
import { type Departure, EntryKey } from "@program/targets/control/events";
import { loopLimit, silentChain, silentTransfer } from "../frame/events.js";
import { type borrow, is, move, type mut, type uint32 } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import {
    Action,
    type Cleanup,
    type End,
    EndValue,
    NoWork,
    Ordered,
    OrderedStart,
    StepRef,
    type Work,
} from "@program/targets/control/cleanup";
import { Group, If } from "../../tree/statement.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { applyChanges, nativeEnd, sampled, writeEnd } from "./ends.js";
import { Chain } from "./release.js";

// Nest only ends that can fail. The next failure supersedes the current error.
export function writeOrdered(
    frame: mut<Frame>,
    source: Source,
    order: Ordered,
    start: OrderedStart,
    limit: uint32,
): void {
    let chain = new Chain();
    for (let i = start.index; i < limit; i += 1) {
        const end = rowAt(order.ends, i);
        const action = nativeEnd(source, end.work);
        if (!action && rowCount(end.before) === 0) {
            continue;
        }
        frame.enter();
        applyChanges(frame, end.before);
        if (action) {
            writeEnd(frame, source, end.work, end.site);
        }
        const items = frame.leave();
        const condition = end.condition;
        if (condition === null && items.count() === 1) {
            chain.include(items.at(0), end.fails);
        } else {
            const block = frame.link.tree.block(items);
            if (condition === null) {
                chain.add(frame.link.tree, new Group(null, block), end.fails);
            } else {
                const test = sampled(frame, condition);
                chain.add(frame.link.tree, new If(test, block, null), end.fails);
            }
        }
    }
    const ends = chain.finish(frame.link.tree);
    for (let i: uint32 = 0; i < ends.count(); i += 1) {
        frame.include(ends.at(i));
    }
}

// An open finally runs after explicit work on an exit. Never move residual
// success or failure actions to the other side of that boundary.
export function nativeLimits(source: Source): Uint32Vector {
    const cleanup: borrow<Cleanup> = source.cleanup;
    let limits = new Uint32Vector(0xffff_ffff);
    for (let i: uint32 = 0; i < rowCount(cleanup.regions); i += 1) {
        const region = rowAt(cleanup.regions, i);
        limits.append(region !== null && is<Ordered>(region.form) ? rowCount(region.form.ends) : 0);
    }
    for (let i: uint32 = 0; i < rowCount(cleanup.entries); i += 1) {
        const entry = rowAt(cleanup.entries, i);
        const scope = entry.scope;
        if (scope === null || !is<OrderedStart>(entry.start)) {
            continue;
        }
        const next = entry.success;
        const failure: borrow<Departure | null> = entry.onFailure;
        if (
            (is<EntryKey>(next) && !silentChain(cleanup, next, null)) ||
            (failure !== null && !silentTransfer(source, failure, null))
        ) {
            limits.replace(scope.position, 0xffff_ffff);
        }
    }
    return move(limits);
}

// A scope can name the final action directly, without an ordered region.
function terminalEnd(cleanup: Cleanup, scope: ScopeRef, owner: BindingRef): boolean {
    let found = false;
    for (let i: uint32 = 0; i < rowCount(cleanup.entries); i += 1) {
        const entry = rowAt(cleanup.entries, i);
        const own = entry.scope;
        if (own === null || own.position !== scope.position) {
            continue;
        }
        if (
            rowCount(entry.sample) !== 0 ||
            rowCount(entry.changes) !== 0 ||
            entry.onFailure !== null ||
            entry.failure !== null ||
            entry.install !== null ||
            is<EntryKey>(entry.success)
        ) {
            return false;
        }
        const start = entry.start;
        if (is<NoWork>(start)) {
            continue;
        }
        if (!is<StepRef>(start)) {
            return false;
        }
        const plan = rowAt(cleanup.generals, start.plan.position);
        const step = rowAt(plan.steps, start.position);
        if (!is<Action>(step) || rowCount(step.before) !== 0 || step.success !== null || step.failure !== null) {
            return false;
        }
        const work: borrow<Work> = step.work;
        if (!is<EndValue>(work) || work.hook !== null || rowCount(work.value.path) !== 0) {
            return false;
        }
        const root = work.value.root;
        if (!is<BindingRef>(root) || root.position !== owner.position) {
            return false;
        }
        found = true;
    }
    return found;
}

// Whether a native loop can end its source itself, as JavaScript does at every way out of the loop.
// After a failure of the body it would keep that failure, so a close that can fail too stays explicit.
export function closedByLoop(frame: Frame, source: Source, owner: BindingRef): boolean {
    const cleanup: borrow<Cleanup> = source.cleanup;
    const scope = source.body.binding(owner).scope;
    const region = rowAt(cleanup.regions, scope.position);
    if (region === null) {
        return terminalEnd(cleanup, scope, owner);
    }
    if (!is<Ordered>(region.form) || rowCount(region.form.ends) !== 1) {
        return false;
    }
    // An open finally writes the end already.
    if (frame.limits.at(scope.position) === 0) {
        return false;
    }
    const end = rowAt(region.form.ends, 0);
    const work: borrow<End> = end.work;
    if (end.fails || rowCount(end.before) !== 0 || !is<EndValue>(work) || rowCount(work.value.path) !== 0) {
        return false;
    }
    const root = work.value.root;
    return is<BindingRef>(root) && root.position === owner.position && lastWork(frame, source, scope);
}

// Explicit work after the end of the scope would stand before the end that the loop writes.
function lastWork(frame: Frame, source: Source, scope: ScopeRef): boolean {
    const cleanup: borrow<Cleanup> = source.cleanup;
    for (let i: uint32 = 0; i < rowCount(cleanup.entries); i += 1) {
        const entry = rowAt(cleanup.entries, i);
        const own = entry.scope;
        if (own === null || own.position !== scope.position || !is<OrderedStart>(entry.start)) {
            continue;
        }
        const next = entry.success;
        if (is<EntryKey>(next) && !silentChain(cleanup, next, frame.limits)) {
            return false;
        }
    }
    return true;
}

export function openEnd(frame: mut<Frame>, source: Source, scope: ScopeRef, at: Point | null): void {
    const region = rowAt(source.cleanup.regions, scope.position);
    if (region === null || !is<Ordered>(region.form)) {
        return;
    }
    let limit = frame.limits.at(scope.position);
    while (limit !== 0 && limit < loopLimit) {
        const end = rowAt(region.form.ends, limit - 1);
        const point = end.activeFrom;
        if (point === null || end.condition !== null || rowCount(end.before) !== 0 || !nativeEnd(source, end.work)) {
            return;
        }
        if (is<Enter>(point) ? at !== null : at === null || !samePoint(point, at)) {
            return;
        }
        limit -= 1;
        frame.limits.replace(scope.position, limit);
        frame.enter();
    }
}

export function closeEnds(frame: mut<Frame>, source: Source, scope: ScopeRef): void {
    const region = rowAt(source.cleanup.regions, scope.position);
    if (region === null || !is<Ordered>(region.form)) {
        return;
    }
    for (let i = frame.limits.at(scope.position); i < rowCount(region.form.ends); i += 1) {
        const items = frame.leave();
        const body = frame.link.tree.block(items);
        frame.limits.replace(scope.position, i + 1);
        const end = rowAt(region.form.ends, i);
        frame.enter();
        writeEnd(frame, source, end.work, end.site);
        const work = frame.leave();
        const finalizer = frame.link.tree.block(work);
        frame.finalize(body, finalizer);
    }
}
