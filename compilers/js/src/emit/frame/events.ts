import type { Uint32Vector } from "@base/identity/uint32-vector";
import {
    type Work,
    OrderedStart,
    Action,
    Install,
    StepRef,
    type Cleanup,
    NoWork,
} from "@program/targets/control/cleanup";
import { type Departure, EntryKey, type Outcome, Path } from "@program/targets/control/events";
import { Point, StatementRef } from "@core/bodies/structure";
import { Error, type borrow, is, type uint32 } from "@platform/core";
import { type List, rowAt, rowCount } from "@platform/list";
import type { SelectedBody } from "@program/targets/control/bodies";
import {
    type Arrival,
    BreakTo,
    CatchAt,
    Closing,
    type Context,
    ContinueAt,
    type Event,
    FinalizeAt,
    Finish,
    Normal,
    Outcomes,
    Raise,
    type Reason,
    ReturnResult,
} from "@program/targets/control/events";

export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    const node = point.node;
    if (is<StatementRef>(node)) {
        return rowAt(body.statement(node).events, point.phase);
    }
    return rowAt(body.expression(node).events, point.phase);
}

export function samePoint(left: Point, right: Point): boolean {
    const a = left.node;
    const b = right.node;
    if (left.phase !== right.phase) {
        return false;
    }
    if (is<StatementRef>(a)) {
        return is<StatementRef>(b) && a.owner.serial === b.owner.serial && a.position === b.position;
    }
    return !is<StatementRef>(b) && a.owner.serial === b.owner.serial && a.position === b.position;
}

function sameClosing(left: List<Point>, right: List<Point>): boolean {
    if (rowCount(left) !== rowCount(right)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(left); i += 1) {
        if (!samePoint(rowAt(left, i), rowAt(right, i))) {
            return false;
        }
    }
    return true;
}

function sameReason(left: Reason, right: Reason): boolean {
    if (is<BreakTo>(left)) {
        return is<BreakTo>(right) && left.loop.position === right.loop.position;
    }
    if (is<ContinueAt>(left)) {
        return is<ContinueAt>(right) && left.loop.position === right.loop.position;
    }
    return (
        (is<Closing>(left) && is<Closing>(right)) ||
        (is<Raise>(left) && is<Raise>(right)) ||
        (is<ReturnResult>(left) && is<ReturnResult>(right)) ||
        (is<Normal>(left) && is<Normal>(right))
    );
}

function sameArrival(left: Arrival, right: Arrival): boolean {
    if (is<Finish>(left)) {
        return is<Finish>(right);
    }
    if (is<FinalizeAt>(left)) {
        return is<FinalizeAt>(right) && left.body.position === right.body.position;
    }
    if (is<CatchAt>(left)) {
        if (!is<CatchAt>(right) || left.handler.position !== right.handler.position) {
            return false;
        }
        const x = left.error;
        const y = right.error;
        return x === null ? y === null : y !== null && x.position === y.position;
    }
    return is<Point>(right) && samePoint(left, right);
}

export function matches(left: Context, right: Context): boolean {
    if (!sameClosing(left.closing, right.closing) || rowCount(left.waiting) !== rowCount(right.waiting)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(left.waiting); i += 1) {
        const x = rowAt(left.waiting, i);
        const y = rowAt(right.waiting, i);
        const a = x.pending.payload;
        const b = y.pending.payload;
        if (
            !samePoint(x.protect, y.protect) ||
            !sameClosing(x.closing, y.closing) ||
            !sameReason(x.pending.reason, y.pending.reason) ||
            !x.pending.mode.same(y.pending.mode) ||
            (a === null ? b !== null : b === null || a.position !== b.position) ||
            rowCount(x.resume) !== rowCount(y.resume)
        ) {
            return false;
        }
        for (let j: uint32 = 0; j < rowCount(x.resume); j += 1) {
            if (!sameArrival(rowAt(x.resume, j), rowAt(y.resume, j))) {
                return false;
            }
        }
    }
    return true;
}

// A native finally can keep the pending payload and successor on the JS stack.
// All of its incoming edges must be silent in the projected cleanup.
export function silent(cleanup: Cleanup, signal: Outcome | null, limits: Uint32Vector | null): boolean {
    return !is<Path>(signal) || silentTransfer(cleanup, signal.transfer, limits);
}

export function silentTransfer(cleanup: Cleanup, departure: Departure, limits: Uint32Vector | null): boolean {
    const first = cleanup.first(departure.entry);
    return !is<EntryKey>(first) || silentChain(cleanup, first, limits);
}

export function silentChain(cleanup: Cleanup, key: EntryKey, limits: Uint32Vector | null): boolean {
    let id = key;
    while (true) {
        const entry = rowAt(cleanup.entries, id.position);
        if (rowCount(entry.changes) !== 0 || rowCount(entry.sample) !== 0) {
            return false;
        }
        const start = entry.start;
        if (!is<NoWork>(start)) {
            const scope = entry.scope;
            if (
                scope === null ||
                limits === null ||
                !is<OrderedStart>(start) ||
                limits.at(scope.position) !== start.index
            ) {
                return false;
            }
        }
        const next = entry.success;
        if (!is<EntryKey>(next)) {
            return true;
        }
        id = next;
    }
}

function nativeTransfer(cleanup: Cleanup, rows: List<Outcomes>): boolean {
    if (rowCount(rows) === 0) {
        return false;
    }
    const type = rowAt(rows, 0).delivered;
    const replaces = rowAt(rows, 0).replacement !== null;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const delivered = row.delivered;
        if (type === null ? delivered !== null : delivered === null || !type.same(delivered)) {
            return false;
        }
        const installation = row.replacement;
        if (installation === null ? replaces : !replaces || !directInstall(cleanup, installation)) {
            return false;
        }
        if (
            !silent(cleanup, row.completed, null) ||
            !silent(cleanup, row.failed, null) ||
            !silent(cleanup, row.left, null) ||
            !silent(cleanup, row.yes, null) ||
            !silent(cleanup, row.no, null) ||
            !silent(cleanup, row.exhausted, null) ||
            !silent(cleanup, row.closed, null)
        ) {
            return false;
        }
    }
    return true;
}

export function outcomesAt(event: Event, active: Context, cleanup: Cleanup): borrow<Outcomes, event> {
    const variants: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    if (is<Outcomes>(variants)) {
        return variants;
    }
    for (let i: uint32 = 0; i < rowCount(variants); i += 1) {
        const row = rowAt(variants, i);
        if (matches(row.context, active)) {
            return row;
        }
    }
    if (nativeTransfer(cleanup, variants)) {
        return rowAt(variants, 0);
    }
    throw new Error("Missing selected departure for this waiting and closing context");
}

export function directInstall(cleanup: Cleanup, key: EntryKey): boolean {
    const first = cleanup.first(key);
    if (!is<EntryKey>(first)) {
        return false;
    }
    const entry = rowAt(cleanup.entries, first.position);
    const start = entry.start;
    if (
        !is<StepRef>(start) ||
        rowCount(entry.sample) !== 0 ||
        rowCount(entry.changes) !== 0 ||
        is<EntryKey>(entry.success) ||
        entry.onFailure !== null
    ) {
        return false;
    }
    return soleInstall(cleanup, start, key);
}

export function soleInstall(cleanup: Cleanup, start: StepRef, expected: EntryKey): boolean {
    const plan = rowAt(cleanup.generals, start.plan.position);
    const step = rowAt(plan.steps, start.position);
    if (!is<Action>(step) || rowCount(step.before) !== 0 || step.success !== null || step.failure !== null) {
        return false;
    }
    const work: borrow<Work> = step.work;
    return (
        is<Install>(work) &&
        work.entry.owner.serial === expected.owner.serial &&
        work.entry.position === expected.position
    );
}
