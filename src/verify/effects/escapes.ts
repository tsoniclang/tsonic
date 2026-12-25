import type { Body } from "../../core/bodies/body.js";
import { bodyOfTarget, Call, EvaluationTarget, RequirementTarget, type Target, ValueTarget } from "../../core/operations/call.js";
import type { Constant } from "../../core/storage/constant.js";
import { Id } from "../../base/identity/id.js";
import { Leave, ThrowExit } from "../../core/operations/control.js";
import { type Edge, wayFailed, wayReleased } from "../../core/bodies/edge.js";
import { type borrow, is, type mut } from "../../platform/core.js";
import type { Course } from "./course.js";
import { type Effects, Escaped } from "./effects.js";

// Whether the closed types say which function runs.
function given(target: Target): boolean {
    return is<RequirementTarget>(target) || (is<ValueTarget>(target) && is<Id<Constant>>(target.callee));
}

// Whether `code` makes the function. Only the instance knows it, and says whether a cleanup method lets its errors out.
function computed(target: Target): boolean { return is<ValueTarget>(target) && is<EvaluationTarget>(target.known); }

// Collects the errors that leave a body. The walk brings every edge here that goes out of the root scope, whatever has made it
// and whatever led to its operation.
export class Escapes {
    private readonly always: boolean;
    private readonly body: borrow<Body, course>;
    private readonly effects: borrow<Effects, course>;
    found: Escaped;

    constructor(course: Course) {
        this.body = course.body;
        this.effects = course.effects;
        this.always = course.always();
        this.found = new Escaped(false, false);
    }

    leave(this: mut<Escapes>, edge: Edge): void {
        if (this.found.written) return;
        if (edge.way.same(wayReleased)) {
            this.found = new Escaped(false, true);
            return;
        }
        const row = this.body.rows.operations.at(edge.operation).operation;
        if (is<Leave>(row)) {
            if (is<ThrowExit>(row.exit)) this.found = new Escaped(true, true);
            return;
        }
        // Nobody inside of the program gets the error of an edge that closes the body.
        if (!edge.way.same(wayFailed)) return;
        // A type can bring a function here that does not fail.
        if (this.always && is<Call>(row) && given(row.target)) return;
        const called = is<Call>(row) ? bodyOfTarget(row.target) : null;
        if (called === null) this.found = new Escaped(!(is<Call>(row) && computed(row.target)), true);
        else if (this.effects.fails(called)) this.found = new Escaped(this.effects.written(called), true);
    }
}
