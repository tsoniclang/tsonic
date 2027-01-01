// The rows of two bodies of one template correspond by their positions.
import { type BindingRef, ExpressionRef, Point } from "../../../core/bodies/structure.js";
import { is, type uint32 } from "../../../platform/core.js";
import { type List, rowAt, rowCount } from "../../../platform/list.js";
import {
    type Arrival,
    BreakTo,
    CatchAt,
    Closing,
    ContinueAt,
    FinalizeAt,
    Finish,
    Normal,
    type Pending,
    Raise,
    ReturnResult,
} from "./events.js";

export function binding(a: BindingRef | null, b: BindingRef | null): boolean {
    return a === null ? b === null : b !== null && a.position === b.position;
}

// Local positions correspond only within a single established template.
export function points(a: Point | null, b: Point | null): boolean {
    if (a === null || b === null) {
        return a === null && b === null;
    }
    const l = a.node;
    const r = b.node;
    if (a.phase !== b.phase) {
        return false;
    }
    return is<ExpressionRef>(l)
        ? is<ExpressionRef>(r) && l.position === r.position
        : !is<ExpressionRef>(r) && l.position === r.position;
}

export function samePending(a: Pending, b: Pending): boolean {
    const u = a.reason;
    const v = b.reason;
    return (
        ((is<Normal>(u) && is<Normal>(v)) ||
            (is<ReturnResult>(u) && is<ReturnResult>(v)) ||
            (is<Raise>(u) && is<Raise>(v)) ||
            (is<Closing>(u) && is<Closing>(v)) ||
            (is<BreakTo>(u) && is<BreakTo>(v) && u.loop.position === v.loop.position) ||
            (is<ContinueAt>(u) && is<ContinueAt>(v) && u.loop.position === v.loop.position)) &&
        binding(a.payload, b.payload) &&
        a.mode.same(b.mode)
    );
}

export function sameArrival(a: Arrival, b: Arrival): boolean {
    return (
        (is<Finish>(a) && is<Finish>(b)) ||
        (is<CatchAt>(a) && is<CatchAt>(b) && a.handler.position === b.handler.position && binding(a.error, b.error)) ||
        (is<FinalizeAt>(a) && is<FinalizeAt>(b) && a.body.position === b.body.position && a.context === b.context) ||
        (is<Point>(a) && is<Point>(b) && points(a, b))
    );
}

export function sameArrivals(a: List<Arrival>, b: List<Arrival>): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        if (!sameArrival(rowAt(a, i), rowAt(b, i))) {
            return false;
        }
    }
    return true;
}

export function samePoints(a: List<Point>, b: List<Point>): boolean {
    if (rowCount(a) !== rowCount(b)) {
        return false;
    }
    for (let i: uint32 = 0; i < rowCount(a); i += 1) {
        if (!points(rowAt(a, i), rowAt(b, i))) {
            return false;
        }
    }
    return true;
}
