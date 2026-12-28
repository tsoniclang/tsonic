import { Arena } from "../../base/identity/arena.js";
import { FailurePaths, FailureStep } from "../../core/bodies/verified.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { closedRoute, departing, failedRoute, type Points, resuming, suspended } from "../state/recording.js";
import type { Body } from "../../core/bodies/body.js";
import { bodyOfTarget, Call, EvaluationTarget, RequirementTarget, SlotTarget, type Target, ValueTarget } from "../../core/operations/call.js";
import type { Constant } from "../../core/storage/constant.js";
import { Id } from "../../base/identity/id.js";
import { Leave, ThrowExit } from "../../core/operations/control.js";
import { type Edge, wayFailed } from "../../core/bodies/edge.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Course } from "./course.js";
import { type Effects, Escaped } from "./effects.js";

// Whether the closed types say which function runs.
function given(target: Target): boolean {
    return is<RequirementTarget>(target) || (is<ValueTarget>(target) && is<Id<Constant>>(target.callee));
}

// Whether `code` makes the function. Only the instance knows it, and says whether a cleanup method lets its errors out.
function computed(target: Target): boolean { return is<ValueTarget>(target) && is<EvaluationTarget>(target.known); }

// Only the failed departure of a call is conditional. In particular,
// a failed end uses the very same operation number on a different edge.
function invocation(body: Body, points: Points, point: uint32): OperationId | null {
    if (points.phase(point) !== departing) return null;
    const id = new Id<OperationRow>(points.site(point));
    const row = body.rows.operations.at(id).operation;
    if (!is<Call>(row)) return null;
    const target = row.target;
    if (bodyOfTarget(target) !== null || is<SlotTarget>(target)) return id;
    return is<ValueTarget>(target) && target.known === null ? id : null;
}

function number(work: mut<PairIndex>, point: uint32): uint32 {
    const next = work.count() + 2;
    return work.insert(point, 0, next) ?? next;
}

// Collects the errors that leave a body. The walk brings every edge here that goes out of the root scope, whatever has made it
// and whatever led to its operation.
export class Escapes {
    private readonly always: boolean;
    private readonly body: borrow<Body, course>;
    private readonly effects: borrow<Effects, course>;
    private found: Escaped;
    private exits: Uint32Vector;

    constructor(course: Course) {
        this.body = course.body;
        this.effects = course.effects;
        this.always = course.always();
        this.found = new Escaped(false, false);
        this.exits = new Uint32Vector(0xffff_ffff);
    }

    // A failed action can have the same operation as the departure it
    // displaces. It is never a second failure of that source operation.
    leave(this: mut<Escapes>, edge: Edge, failedEnd: boolean, closing: boolean, point: uint32 | null): void {
        const escaped = failedEnd ? new Escaped(false, true) : this.failure(edge);
        if (!escaped.fails) return;
        if (closing) this.found.onClose();
        else {
            this.found = this.found.union(escaped);
            if (point !== null) this.exits.append(point);
        }
    }

    // A jump can restore ordinary handlers while the caller is still
    // closing the producer. Trace only failures that actually escaped.
    finish(points: Points): Escaped {
        let result = this.found;
        if (result.closes() || this.exits.count() === 0 || !points.hasClosing()) return result;
        let work = new PairIndex();
        for (let i: uint32 = 0; i < this.exits.count(); i += 1) work.insert(this.exits.at(i), 0, 0);
        for (let i: uint32 = 0; i < work.count(); i += 1) {
            const point = work.leftAt(i);
            const limit = work.rightAt(i);
            for (let p: uint32 = 0; p < points.incoming(point); p += 1) {
                const edge = points.predecessor(point, p);
                const from = points.from(edge);
                if (points.phase(from) === suspended && points.route(edge) === closedRoute) {
                    result.onClose();
                    return result;
                }
                const mate = points.mate(edge);
                if (mate === null) work.insert(from, limit, 0);
                else if (points.phase(point) === resuming) {
                    // Look for a close inside the finalizer, but cross its
                    // entry only through this return's matching caller.
                    work.insert(mate, limit, 0);
                    work.insert(from, points.frame(from), 0);
                } else if (points.frame(point) !== limit) work.insert(from, limit, 0);
            }
        }
        return result;
    }

    // Project only the predecessors of actual escapes. No control frame,
    // ownership state or program-wide graph is retained in the checked body.
    paths(points: Points): FailurePaths | null {
        if (this.exits.count() === 0 || !points.predecessors) return null;
        let work = new PairIndex();
        let steps = new Arena<FailureStep>();
        for (let i: uint32 = 0; i < this.exits.count(); i += 1) {
            steps.add(new FailureStep(number(work, this.exits.at(i)), null, 1));
        }
        let conditional = false;
        for (let i: uint32 = 0; i < work.count(); i += 1) {
            const point = work.leftAt(i);
            const to = work.valueAt(i);
            const call = invocation(this.body, points, point);
            if (points.incoming(point) === 0) steps.add(new FailureStep(0, null, to));
            for (let j: uint32 = 0; j < points.incoming(point); j += 1) {
                const edge = points.predecessor(point, j);
                const from = number(work, points.from(edge));
                const mate = points.mate(edge);
                if (call !== null && points.route(edge) === failedRoute) {
                    steps.add(new FailureStep(from, call, to));
                    conditional = true;
                } else if (mate !== null && points.phase(point) === resuming) {
                    steps.add(new FailureStep(from, number(work, mate), to));
                } else steps.add(new FailureStep(from, null, to));
            }
        }
        if (!conditional) return null;
        return new FailurePaths(move(steps), work.count() + 2);
    }

    private failure(edge: Edge): Escaped {
        const row = this.body.rows.operations.at(edge.operation).operation;
        if (is<Leave>(row)) return new Escaped(is<ThrowExit>(row.exit), is<ThrowExit>(row.exit));
        if (!edge.way.same(wayFailed)) return new Escaped(false, false);
        if (!is<Call>(row)) return new Escaped(true, true);
        if (this.always && given(row.target)) return new Escaped(false, false);
        const body = bodyOfTarget(row.target);
        if (body === null) return new Escaped(!computed(row.target), true);
        return new Escaped(this.effects.written(body), this.effects.fails(body));
    }
}
