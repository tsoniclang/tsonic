import { ListAction, machineFails, MachineTarget, Resize } from "../../core/operations/machine.js";
import { Outcome } from "../../core/bodies/verified.js";
import { Id } from "../../base/identity/id.js";
import { bodyOfTarget, Call, CopyTarget, EvaluationTarget, externalOfTarget } from "../../core/operations/call.js";
import { Arithmetic, Bound, type Compute, Convert, OpenCompute, Test } from "../../core/operations/compute.js";
import { Advance, Await, Produce } from "../../core/operations/control.js";
import type { Operation } from "../../core/operations/operation.js";
import { Borrow, Copy, Move } from "../../core/operations/transfer.js";
import type { PlaceId } from "../../core/storage/place.js";
import type { Slot } from "../../core/storage/slot.js";
import { Split } from "../../core/operations/split.js";
import { is } from "../../platform/core.js";
import { calleeOf, type Course } from "./course.js";

export const nowhere = new Outcome(false, false, false);
// Reached, without a way out. Also the initial answer for an operation with blocks.
export const entered = new Outcome(true, false, false);

const completes = new Outcome(true, false, true);
const mayFail = new Outcome(true, true, true);

function continuing(fails: boolean): Outcome {
    return fails ? mayFail : completes;
}

export function computeFails(operation: Compute): boolean {
    if (is<Arithmetic>(operation)) {
        return operation.fails;
    }
    if (is<Convert>(operation)) {
        return operation.fails;
    }
    if (is<OpenCompute>(operation)) {
        return operation.fails;
    }
    // A bound operation carries the failure decision of its selected implementation.
    return is<Bound>(operation) && operation.fails;
}

function callOutcome(course: Course, row: Call): Outcome {
    const target = row.target;
    const body = bodyOfTarget(target);
    if (body !== null) {
        return new Outcome(true, course.fails(body), course.effects.completes(body));
    }
    if (is<CopyTarget>(target)) {
        return mayFail;
    }
    if (is<EvaluationTarget>(target)) {
        const read = row.result;
        return read !== null && course.evidence.isNever(course.body.rows.slots.at(read).type) ? entered : completes;
    }
    if (is<MachineTarget>(target)) {
        const operation = target.operation;
        if (is<ListAction>(operation) && is<Resize>(operation.action)) {
            // No new element may be needed, even if the selected copy cannot return.
            const clone = operation.action.clone;
            return continuing(clone === null ? course.opens() : course.fails(clone));
        }
        const fails = machineFails(operation, row.inputs.count);
        return course.evidence.returns(target, null) ? continuing(fails) : new Outcome(true, fails, false);
    }
    const external = externalOfTarget(row.target);
    const fails = external === null || course.evidence.mayFail(external);
    // Only the type says something about another function value, an interface or an open target.
    return new Outcome(true, fails, course.evidence.returns(target, calleeOf(course.body, row)));
}

// The place that an operation reads because the source names it.
export function readPlace(operation: Operation): PlaceId | null {
    if (is<Copy>(operation)) {
        return operation.place;
    }
    if (is<Move>(operation)) {
        return operation.place;
    }
    if (is<Borrow>(operation)) {
        return operation.place;
    }
    return is<Test>(operation) ? operation.place : null;
}

// For an operation that is no `Leave` and has no blocks except those at the end of a sequence.
export function advanceOutcome(course: Course, operation: Advance): Outcome {
    return continuing(is<Produce>(operation.item) && course.executionMayFail(operation.source));
}

export function outcomeOf(course: Course, operation: Operation): Outcome {
    if (is<Call>(operation)) {
        return callOutcome(course, operation);
    }
    const read = readPlace(operation);
    if (read !== null && course.evidence.isNever(course.body.rows.places.at(read).type)) {
        return entered;
    }
    if (is<Compute>(operation)) {
        return continuing(computeFails(operation) && !course.before());
    }
    if (is<Await>(operation)) {
        const task = operation.task;
        if (!is<Id<Slot>>(task)) {
            return new Outcome(true, true, true);
        }
        const result = course.evidence.taskResult(course.body.rows.slots.at(task).type);
        return new Outcome(true, course.executionMayFail(task), result === null || !course.evidence.isNever(result));
    }
    if (is<Advance>(operation)) {
        return advanceOutcome(course, operation);
    }
    if (is<Split>(operation)) {
        return continuing(operation.fails && !course.before());
    }
    return completes;
}
