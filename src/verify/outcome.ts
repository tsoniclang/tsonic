import { Id } from "../base/id.js";
import { BuiltInTarget, builtLock, Call, EvaluationTarget, ValueTarget } from "../core/call.js";
import { Arithmetic, Bound, type Compute, Convert, Unary } from "../core/compute.js";
import { Await, Start, Yield } from "../core/control.js";
import type { ExternalKey, InstanceKey } from "../core/key.js";
import type { Operation } from "../core/operation.js";
import type { Slot } from "../core/slot.js";
import { is, type ImplicitlyCopyable } from "../platform/core.js";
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
    return is<Bound>(operation) && operation.fails;
}

function callOutcome(course: Course, row: Call): Outcome {
    const target = row.target;
    const known = is<ValueTarget>(target) ? target.known : is<Id<InstanceKey>>(target) ? target : null;
    if (known !== null) return new Outcome(course.effects.fails(known), course.effects.completes(known), false);
    if (is<EvaluationTarget>(target)) return new Outcome(false, true, false);
    if (is<BuiltInTarget>(target)) return new Outcome(target.operation.same(builtLock), true, false);
    const fails = !is<Id<ExternalKey>>(target) || course.evidence.mayFail(target);
    // Only the type says something about another function value, an interface or an open target.
    return new Outcome(fails, course.evidence.returns(target, calleeOf(course.body, row)), false);
}

export function suspends(operation: Operation): boolean { return is<Start | Await | Yield>(operation); }

// For an operation without blocks that is not a `Leave`.
export function outcomeOf(course: Course, operation: Operation): Outcome {
    if (is<Call>(operation)) return callOutcome(course, operation);
    if (is<Compute>(operation)) return new Outcome(computeFails(operation), true, false);
    if (is<Await>(operation)) {
        const task = operation.task;
        const settles = !is<Id<Slot>>(task) || course.evidence.settles(course.body.rows.slots.at(task).type);
        return new Outcome(true, settles, true);
    }
    return new Outcome(false, true, suspends(operation));
}
