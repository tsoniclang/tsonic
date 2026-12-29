import { CallPoints, Call as CallExpression } from "../../core/bodies/expressions.js";
import { Handoff, Invoke as InvokePhase, type Point } from "../../core/bodies/structure.js";
import { Call, type Target, ValueTarget } from "../../core/operations/call.js";
import type { Origin } from "../../core/storage/origin.js";
import { is, move, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { Child } from "../../core/bodies/links.js";
import type { Taken } from "../../core/storage/place.js";
import type { Run, BodyPool } from "../../core/storage/run.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Frame } from "./frame.js";

export class Invoked implements ImplicitlyCopyable {
    readonly result: SlotId | null;
    readonly target: Target;
    readonly handoff: Point;
    readonly invoke: Point;
    readonly bounds: Point | null;

    constructor(result: SlotId | null, target: Target, handoff: Point, invoke: Point, bounds: Point | null) {
        this.result = result;
        this.target = target;
        this.handoff = handoff;
        this.invoke = invoke;
        this.bounds = bounds;
    }

    expression(frame: mut<Frame>, count: uint32, receiver: boolean): CallExpression<Child, Target> {
        const callee = is<ValueTarget>(this.target) ? frame.occurrences.child(this.handoff) : null;
        const self = receiver ? frame.occurrences.child(this.handoff) : null;
        const inputs = frame.occurrences.children(receiver ? count - 1 : count, this.handoff);
        return new CallExpression<Child, Target>(
            this.target,
            callee,
            self,
            move(inputs),
            new CallPoints(this.handoff, this.invoke, this.bounds),
        );
    }
}

export function invocation(
    frame: mut<Frame>,
    origin: Origin,
    target: Target,
    result: SlotId | null,
    inputs: Run<Taken, BodyPool> | null,
    bounds: Point | null,
): Invoked {
    const handoff = frame.builder.point(new Handoff());
    const invoke = frame.builder.point(new InvokePhase());
    if (inputs !== null) {
        frame.emitAt(origin, new Call(result, target, inputs), invoke);
    }
    return new Invoked(result, target, handoff, invoke, bounds);
}

export function unary(
    frame: mut<Frame>,
    origin: Origin,
    target: Target,
    result: SlotId | null,
    input: Taken | null,
): Invoked {
    if (input === null) {
        return invocation(frame, origin, target, null, null, null);
    }
    const given = frame.builder.rows.taken.add(input);
    const args = frame.builder.rows.pool.single(given);
    return invocation(frame, origin, target, result, args, null);
}
