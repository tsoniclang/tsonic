import { Id } from "../base/id.js";
import { bodyOfTarget, BuiltInTarget, Call, EvaluationTarget, externalOfTarget } from "../core/call.js";
import { Arithmetic, Bound, Compare, type Compute, Convert, Find, Unary } from "../core/compute.js";
import { Advance, Await, Start, Stop, Yield } from "../core/control.js";
import type { Operation } from "../core/operation.js";
import type { Slot } from "../core/slot.js";
import { Split } from "../core/split.js";
import { is, type ImplicitlyCopyable } from "../platform/core.js";
import { positions } from "../types/operators.js";
import { calleeOf, type Course } from "./course.js";

// How control can go on from an operation that was reached.
export class Outcome implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly completes: boolean;
    // The body can be closed while it waits here.
    readonly closes: boolean;

    constructor(fails: boolean, completes: boolean, closes: boolean) {
        this.fails = fails;
        this.completes = completes;
        this.closes = closes;
    }

    reached(): boolean { return this.fails || this.completes || this.closes; }
}

// Also the outcome of an operation that is not reached.
export const nowhere = new Outcome(false, false, false);

export function computeFails(operation: Compute): boolean {
    if (is<Arithmetic>(operation)) return operation.fails;
    if (is<Unary>(operation)) return operation.fails;
    if (is<Convert>(operation)) return operation.fails;
    // The texts of two positions can be different.
    if (is<Compare>(operation)) return positions(operation.subject);
    if (is<Find>(operation)) return operation.fails;
    return is<Bound>(operation) && operation.fails;
}

function callOutcome(course: Course, row: Call): Outcome {
    const target = row.target;
    const body = bodyOfTarget(target);
    if (body !== null) return new Outcome(course.effects.fails(body), course.effects.completes(body), false);
    if (is<EvaluationTarget>(target)) return new Outcome(false, true, false);
    if (is<BuiltInTarget>(target)) return new Outcome(target.operation.fails(row.inputs.count), true, false);
    const external = externalOfTarget(target);
    const fails = external === null || course.evidence.mayFail(external);
    // Only the type says something about another function value, an interface or an open target.
    return new Outcome(fails, course.evidence.returns(target, calleeOf(course.body, row)), false);
}

export function suspends(operation: Operation): boolean {
    return is<Advance>(operation) ? operation.waits : is<Start | Await | Yield>(operation);
}

// For an operation that is no `Leave` and has no blocks except those at the end of a sequence.
export function outcomeOf(course: Course, operation: Operation): Outcome {
    if (is<Call>(operation)) return callOutcome(course, operation);
    if (is<Compute>(operation)) return new Outcome(computeFails(operation), true, false);
    if (is<Await>(operation)) {
        const task = operation.task;
        const settles = !is<Id<Slot>>(task) || course.evidence.settles(course.body.rows.slots.at(task).type);
        return new Outcome(true, settles, true);
    }
    if (is<Advance>(operation)) return new Outcome(true, true, operation.waits);
    if (is<Split>(operation)) return new Outcome(operation.fails, true, false);
    if (is<Stop>(operation)) return nowhere;
    return new Outcome(false, true, suspends(operation));
}
