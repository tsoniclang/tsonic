import type { Body } from "../../core/bodies/body.js";
import { bodyOfTarget, Call, EvaluationTarget, RequirementTarget, type Target, ValueTarget } from "../../core/operations/call.js";
import type { Constant } from "../../core/storage/constant.js";
import { Id } from "../../base/identity/id.js";
import { Leave, ThrowExit } from "../../core/operations/control.js";
import { type Edge, wayFailed } from "../../core/bodies/edge.js";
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

    // A failed action can have the same operation as the departure it
    // displaces. It is never a second failure of that source operation.
    leave(this: mut<Escapes>, edge: Edge, failedEnd: boolean, closing: boolean): void {
        const escaped = failedEnd ? new Escaped(false, true) : this.failure(edge);
        if (!escaped.fails) return;
        if (closing) this.found.onClose();
        else this.found = this.found.union(escaped);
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
