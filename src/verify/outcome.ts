import { Id } from "../base/id.js";
import { BuiltInTarget, builtLock, Call, ValueTarget } from "../core/call.js";
import { Arithmetic, Bound, type Compute, Convert, Unary } from "../core/compute.js";
import { Await } from "../core/control.js";
import type { InstanceKey } from "../core/key.js";
import type { Operation } from "../core/operation.js";
import { is, type ImplicitlyCopyable } from "../platform/core.js";
import { calleeOf, type Course } from "./course.js";

// How control can go on from an operation that was reached.
export class Outcome implements ImplicitlyCopyable {
    readonly fails: boolean;
    readonly completes: boolean;

    constructor(fails: boolean, completes: boolean) {
        this.fails = fails;
        this.completes = completes;
    }
}

// Also the outcome of an operation that is not reached.
export const nowhere = new Outcome(false, false);

function computeFails(operation: Compute): boolean {
    if (is<Arithmetic>(operation)) return operation.fails;
    if (is<Unary>(operation)) return operation.fails;
    if (is<Convert>(operation)) return operation.fails;
    return is<Bound>(operation) && operation.fails;
}

function callOutcome(course: Course, row: Call): Outcome {
    const target = row.target;
    const known = is<ValueTarget>(target) ? target.known : is<Id<InstanceKey>>(target) ? target : null;
    if (known !== null) return new Outcome(course.effects.fails(known), course.effects.completes(known));
    if (is<BuiltInTarget>(target)) return new Outcome(target.operation.same(builtLock), true);
    // Only the type says something about another function value, an interface or an open target.
    return new Outcome(true, course.evidence.returns(target, calleeOf(course.body, row)));
}

// For an operation without blocks that is not a `Leave`.
export function outcomeOf(course: Course, operation: Operation): Outcome {
    if (is<Call>(operation)) return callOutcome(course, operation);
    if (is<Compute>(operation)) return new Outcome(computeFails(operation), true);
    return new Outcome(is<Await>(operation), true);
}
