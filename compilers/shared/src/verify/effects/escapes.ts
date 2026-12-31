import { cloneOf, MachineTarget } from "../../core/operations/machine.js";
import { Arena } from "../../base/identity/arena.js";
import { FailurePaths, FailureStep } from "../../core/bodies/verified.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import {
    beforeOperation,
    closedRoute,
    departing,
    failedEnd,
    failedRoute,
    type Points,
    replacing,
    resuming,
    shortening,
    suspended,
} from "../state/recording.js";
import type { Body } from "../../core/bodies/body.js";
import {
    bodyOfTarget,
    Call,
    type OpenTarget,
    EvaluationTarget,
    SlotTarget,
    type Target,
    ValueTarget,
} from "../../core/operations/call.js";
import type { Constant } from "../../core/storage/constant.js";
import { Id } from "../../base/identity/id.js";
import { Leave, ThrowExit } from "../../core/operations/control.js";
import { type Edge, wayFailed } from "../../core/bodies/edge.js";
import { type borrow, is, move, type mut, type uint32 } from "../../platform/core.js";
import type { Course } from "./course.js";
import { type Effects, Escaped } from "./effects.js";

// Whether the closed types say which function runs.
function given(target: Target): boolean {
    return (
        (is<OpenTarget>(target) && !is<EvaluationTarget>(target)) ||
        (is<ValueTarget>(target) && is<Id<Constant>>(target.callee))
    );
}

// Whether `code` makes the function. Only the instance knows it, and says whether a cleanup method lets its errors out.
function computed(target: Target): boolean {
    return is<ValueTarget>(target) && is<EvaluationTarget>(target.known);
}

// Only a failed departure depends on the invocation. In particular,
// a failed end uses the very same operation number on a different edge.
function invocation(body: Body, points: Points, point: uint32): OperationId | null {
    if (points.phase(point) !== departing) {
        return null;
    }
    const id = new Id<OperationRow>(points.site(point));
    const row = body.rows.operations.at(id).operation;
    if (!is<Call>(row)) {
        return null;
    }
    const target = row.target;
    if (is<MachineTarget>(target) && cloneOf(target.operation) !== null) {
        return id;
    }
    if (bodyOfTarget(target) !== null || is<SlotTarget>(target)) {
        return id;
    }
    return is<ValueTarget>(target) && target.known === null ? id : null;
}

// Local premises for the final verification walk. Earlier walks only
// need the distinction between a possible failure and none.
export class EndReasons {
    private readonly tracing: boolean;
    private leaves: PairIndex;
    private sources: PairIndex;
    private steps: Arena<FailureStep>;
    count: uint32;

    constructor(tracing: boolean) {
        this.tracing = tracing;
        this.leaves = new PairIndex();
        this.sources = new PairIndex();
        this.steps = new Arena<FailureStep>();
        this.count = 2;
    }

    local(this: mut<EndReasons>, slot: SlotId): uint32 {
        if (!this.tracing) {
            return 1;
        }
        const id = this.count;
        const prior = this.leaves.insert(slot.position, 1, id);
        if (prior !== null) {
            return prior;
        }
        this.count += 1;
        this.steps.add(new FailureStep(0, slot, id));
        return id;
    }

    type(this: mut<EndReasons>, type: TypeId): uint32 {
        if (!this.tracing) {
            return 1;
        }
        const id = this.count;
        const prior = this.leaves.insert(type.position, 0, id);
        if (prior !== null) {
            return prior;
        }
        this.count += 1;
        this.steps.add(new FailureStep(0, type, id));
        return id;
    }

    either(this: mut<EndReasons>, first: uint32, second: uint32): uint32 {
        if (first === 0) {
            return second;
        }
        if (second === 0 || first === second) {
            return first;
        }
        const id = this.count;
        this.count += 1;
        this.steps.add(new FailureStep(first, null, id));
        this.steps.add(new FailureStep(second, null, id));
        return id;
    }

    // A join can bring a different release list to the same failed end.
    note(this: mut<EndReasons>, point: uint32, scope: uint32, reason: uint32): void {
        if (!this.tracing) {
            return;
        }
        const id = this.count;
        const prior = this.sources.insert(point, scope, id);
        if (prior === null) {
            this.count += 1;
        }
        this.steps.add(new FailureStep(reason, null, prior ?? id));
    }

    // The rule determines a write's old value and a call's removed
    // elements at input. The release starts after that input succeeds.
    at(points: Points, point: uint32, scope: uint32): uint32 | null {
        const phase = points.phase(point);
        if (scope !== 0 || (phase !== replacing && phase !== shortening)) {
            return this.sources.lookup(point, scope);
        }
        if (points.incoming(point) !== 1) {
            return null;
        }
        const source = points.from(points.predecessor(point, 0));
        if (points.phase(source) !== beforeOperation || points.site(source) !== points.site(point)) {
            return null;
        }
        return this.sources.lookup(source, scope);
    }

    append(steps: mut<Arena<FailureStep>>): void {
        for (let i: uint32 = 0; i < this.steps.count(); i += 1) {
            steps.add(this.steps.at(new Id<FailureStep>(i)));
        }
    }
}

function number(work: mut<PairIndex>, point: uint32, base: uint32): uint32 {
    const next = work.count() + base;
    return work.insert(point, 0, next) ?? next;
}

// Collects the errors that leave a body. The walk brings every edge here that goes out of the root scope, whatever has made it
// and whatever led to its operation.
export class Escapes {
    private readonly always: boolean;
    private readonly body: borrow<Body, course>;
    private readonly effects: borrow<Effects, course>;
    private found: Escaped;
    private exits: Arena<FailureStep>;

    constructor(course: Course) {
        this.body = course.body;
        this.effects = course.effects;
        this.always = course.always();
        this.found = new Escaped(false, false);
        this.exits = new Arena<FailureStep>();
    }

    // A failed action can have the same operation as the departure it
    // displaces. It is never a second failure of that source operation.
    leave(
        this: mut<Escapes>,
        edge: Edge,
        failedEnd: boolean,
        closing: boolean,
        point: uint32 | null,
        reason: uint32 | null,
    ): void {
        const escaped = failedEnd ? new Escaped(false, true) : this.failure(edge);
        if (!escaped.fails) {
            return;
        }
        if (closing) {
            this.found.onClose();
        } else {
            this.found = this.found.union(escaped);
            if (point !== null) {
                this.exits.add(new FailureStep(point, reason, 1));
            }
        }
    }

    // A jump can restore ordinary handlers while the caller is still
    // closing the producer. Trace only failures that actually escaped.
    finish(points: Points): Escaped {
        let result = this.found;
        if (result.closes() || this.exits.count() === 0 || !points.hasClosing()) {
            return result;
        }
        let work = new PairIndex();
        for (let i: uint32 = 0; i < this.exits.count(); i += 1) {
            work.insert(this.exits.at(new Id<FailureStep>(i)).from, 0, 0);
        }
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
                if (mate === null) {
                    work.insert(from, limit, 0);
                } else if (points.phase(point) === resuming) {
                    // Look for a close inside the finalizer, but cross its
                    // entry only through this return's matching caller.
                    work.insert(mate, limit, 0);
                    work.insert(from, points.frame(from), 0);
                } else if (points.frame(point) !== limit) {
                    work.insert(from, limit, 0);
                }
            }
        }
        return result;
    }

    // Project only the predecessors of actual escapes. No control frame,
    // ownership state or program-wide graph is retained in the checked body.
    paths(points: Points, reasons: EndReasons): FailurePaths | null {
        if (this.exits.count() === 0 || !points.predecessors) {
            return null;
        }
        let work = new PairIndex();
        let steps = new Arena<FailureStep>();
        let conditional = false;
        const base = reasons.count;
        for (let i: uint32 = 0; i < this.exits.count(); i += 1) {
            const exit = this.exits.at(new Id<FailureStep>(i));
            if (exit.also !== null) {
                conditional = true;
            }
            steps.add(new FailureStep(number(work, exit.from, base), exit.also, 1));
        }
        for (let i: uint32 = 0; i < work.count(); i += 1) {
            const point = work.leftAt(i);
            const to = work.valueAt(i);
            const call = invocation(this.body, points, point);
            if (points.incoming(point) === 0) {
                steps.add(new FailureStep(0, null, to));
            }
            for (let j: uint32 = 0; j < points.incoming(point); j += 1) {
                const edge = points.predecessor(point, j);
                const from = number(work, points.from(edge), base);
                const mate = points.mate(edge);
                if (call !== null && points.route(edge) === failedRoute) {
                    steps.add(new FailureStep(from, call, to));
                    conditional = true;
                } else if (points.phase(point) === failedEnd && points.route(edge) === failedRoute) {
                    const reason = reasons.at(points, points.from(edge), points.failureScope(point));
                    if (reason !== null) {
                        conditional = true;
                    }
                    steps.add(new FailureStep(from, reason, to));
                } else if (mate !== null && points.phase(point) === resuming) {
                    steps.add(new FailureStep(from, number(work, mate, base), to));
                } else {
                    steps.add(new FailureStep(from, null, to));
                }
            }
        }
        if (!conditional) {
            return null;
        }
        reasons.append(steps);
        return new FailurePaths(move(steps), work.count() + base);
    }

    private failure(edge: Edge): Escaped {
        const row = this.body.rows.operations.at(edge.operation).operation;
        if (is<Leave>(row)) {
            return new Escaped(is<ThrowExit>(row.exit), is<ThrowExit>(row.exit));
        }
        if (!edge.way.same(wayFailed)) {
            return new Escaped(false, false);
        }
        if (!is<Call>(row)) {
            return new Escaped(true, true);
        }
        if (this.always && given(row.target)) {
            return new Escaped(false, false);
        }
        const body = is<MachineTarget>(row.target) ? cloneOf(row.target.operation) : bodyOfTarget(row.target);
        if (body === null) {
            return new Escaped(!computed(row.target), true);
        }
        return new Escaped(this.effects.written(body), this.effects.fails(body));
    }
}
