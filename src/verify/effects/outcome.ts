import { Id } from "../../base/identity/id.js";
import { bodyOfTarget, BuiltInTarget, Call, EvaluationTarget, externalOfTarget } from "../../core/operations/call.js";
import { Arithmetic, Bound, Compare, type Compute, Convert, Find, OpenCompute, Test, Unary } from "../../core/operations/compute.js";
import { Advance, Await } from "../../core/operations/control.js";
import type { Operation } from "../../core/operations/operation.js";
import { Borrow, Copy, Move } from "../../core/operations/transfer.js";
import type { PlaceId } from "../../core/storage/place.js";
import type { Slot } from "../../core/storage/slot.js";
import { Split } from "../../core/operations/split.js";
import { suspends } from "../../core/bodies/walk.js";
import { is, type ImplicitlyCopyable } from "../../platform/core.js";
import { positions } from "../../types/domains/operators.js";
import { calleeOf, type Course } from "./course.js";

// How control can go on from an operation. One that is reached can still have no way, like a call that never ends.
export class Outcome implements ImplicitlyCopyable {
    readonly reached: boolean;
    readonly fails: boolean;
    readonly completes: boolean;
    // The body can be closed while it waits here.
    readonly closes: boolean;

    constructor(reached: boolean, fails: boolean, completes: boolean, closes: boolean) {
        this.reached = reached;
        this.fails = fails;
        this.completes = completes;
        this.closes = closes;
    }
}

export const nowhere = new Outcome(false, false, false, false);
// Reached, without a way out. Also the initial answer for an operation with blocks.
export const entered = new Outcome(true, false, false, false);

const completes = new Outcome(true, false, true, false);
const mayFail = new Outcome(true, true, true, false);

function continuing(fails: boolean): Outcome { return fails ? mayFail : completes; }

export function computeFails(operation: Compute): boolean {
    if (is<Arithmetic>(operation)) return operation.fails;
    if (is<Unary>(operation)) return operation.fails;
    if (is<Convert>(operation)) return operation.fails;
    if (is<OpenCompute>(operation)) return operation.fails;
    // The texts of two positions can be different.
    if (is<Compare>(operation)) return positions(operation.subject);
    if (is<Find>(operation)) return operation.fails;
    return is<Bound>(operation) && operation.fails;
}

function callOutcome(course: Course, row: Call): Outcome {
    const target = row.target;
    const body = bodyOfTarget(target);
    if (body !== null) return new Outcome(true, course.fails(body), course.effects.completes(body), false);
    if (is<EvaluationTarget>(target)) {
        const read = row.result;
        return read !== null && course.evidence.isNever(course.body.rows.slots.at(read).type) ? entered : completes;
    }
    if (is<BuiltInTarget>(target)) {
        const fails = target.operation.fails(row.inputs.count);
        return course.evidence.returns(target, null) ? continuing(fails) : new Outcome(true, fails, false, false);
    }
    const external = externalOfTarget(target);
    const fails = external === null || course.evidence.mayFail(external);
    // Only the type says something about another function value, an interface or an open target.
    return new Outcome(true, fails, course.evidence.returns(target, calleeOf(course.body, row)), false);
}

// The place that an operation reads because the source names it.
export function readPlace(operation: Operation): PlaceId | null {
    if (is<Copy>(operation)) return operation.place;
    if (is<Move>(operation)) return operation.place;
    if (is<Borrow>(operation)) return operation.place;
    if (is<Find>(operation)) return operation.map;
    return is<Test>(operation) ? operation.place : null;
}

// For an operation that is no `Leave` and has no blocks except those at the end of a sequence.
export function outcomeOf(course: Course, operation: Operation): Outcome {
    if (is<Call>(operation)) return callOutcome(course, operation);
    const read = readPlace(operation);
    if (read !== null && course.evidence.isNever(course.body.rows.places.at(read).type)) return entered;
    if (is<Compute>(operation)) return continuing(computeFails(operation) && !course.before());
    if (is<Await>(operation)) {
        const task = operation.task;
        const settles = !is<Id<Slot>>(task) || course.evidence.settles(course.body.rows.slots.at(task).type);
        return new Outcome(true, true, settles, true);
    }
    if (is<Advance>(operation)) return new Outcome(true, true, true, operation.waits);
    if (is<Split>(operation)) return continuing(operation.fails && !course.before());
    return suspends(operation) ? new Outcome(true, false, true, true) : completes;
}
