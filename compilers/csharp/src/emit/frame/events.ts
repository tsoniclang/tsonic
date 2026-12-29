import { rowAt, rowCount, type List } from "@platform/list";
import { StatementRef } from "@core/bodies/structure";
import {
    BreakTo,
    ContinueAt,
    Normal,
    Raise,
    ReturnResult,
    Closing,
    CatchAt,
    FinalizeAt,
    Finish,
    type Reason,
    type Arrival,
} from "@program/targets/control/events";
import { Point } from "@core/bodies/structure";
import type { SelectedBody } from "@program/targets/control/bodies";
import { type Context, type Event, Outcomes } from "@program/targets/control/events";

export function eventAt(body: SelectedBody, point: Point): borrow<Event, body> {
    const node = point.node;
    if (is<StatementRef>(node)) {
        return rowAt(body.statement(node).events, point.phase);
    }
    return rowAt(body.expression(node).events, point.phase);
}

export function outcomesAt(event: Event, active: Context): borrow<Outcomes, event> {
    const choices: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    if (is<Outcomes>(choices)) {
        return choices;
    }
    for (let i: uint32 = 0; i < rowCount(choices); i += 1) {
        const choice = rowAt(choices, i);
        if (sameContext(choice.context, active)) {
            return choice;
        }
    }
    throw new Error("No outcome for this waiting and closing context");
}
function samePoint(a: Point, b: Point): boolean {
    return (
        a.phase === b.phase &&
        a.node.position === b.node.position &&
        is<StatementRef>(a.node) === is<StatementRef>(b.node) &&
        a.node.owner.serial === b.node.owner.serial
    );
}

function sameReason(a: Reason, b: Reason): boolean {
    if (is<BreakTo>(a)) {
        return is<BreakTo>(b) && a.loop.position === b.loop.position;
    }
    if (is<ContinueAt>(a)) {
        return is<ContinueAt>(b) && a.loop.position === b.loop.position;
    }
    return (
        (is<Normal>(a) && is<Normal>(b)) ||
        (is<ReturnResult>(a) && is<ReturnResult>(b)) ||
        (is<Raise>(a) && is<Raise>(b)) ||
        (is<Closing>(a) && is<Closing>(b))
    );
}

function sameArrival(a: Arrival, b: Arrival): boolean {
    if (is<Finish>(a)) {
        return is<Finish>(b);
    }
    if (is<CatchAt>(a)) {
        return is<CatchAt>(b) && a.handler.position === b.handler.position;
    }
    if (is<FinalizeAt>(a)) {
        return is<FinalizeAt>(b) && a.body.position === b.body.position && a.context === b.context;
    }
    return is<Point>(b) && samePoint(a, b);
}

function samePoints(a: List<Point>, b: List<Point>): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        if (!samePoint(rowAt(a, i), rowAt(b, i))) {
            return false;
        }
    }
    return true;
}

function sameContext(a: Context, b: Context): boolean {
    if (rowCount(a.waiting) !== rowCount(b.waiting) || !samePoints(a.closing, b.closing)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a.waiting); i += 1) {
        const x = rowAt(a.waiting, i);
        const y = rowAt(b.waiting, i);
        const p = x.pending.payload;
        const q = y.pending.payload;
        if (
            !samePoint(x.protect, y.protect) ||
            !sameReason(x.pending.reason, y.pending.reason) ||
            !x.pending.mode.same(y.pending.mode) ||
            (p === null ? q !== null : q === null || p.position !== q.position) ||
            rowCount(x.resume) !== rowCount(y.resume) ||
            !samePoints(x.closing, y.closing)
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

export function resumeAt(event: Event, index: uint32): borrow<Outcomes, event> {
    const choices: borrow<Outcomes | List<Outcomes>> = event.outcomes;
    if (is<Outcomes>(choices)) {
        return choices;
    }
    return rowAt(choices, index);
}
