import { Id } from "../base/id.js";
import { IdList } from "../base/id-list.js";
import { Call, type EvaluationTarget, ValueTarget } from "../core/call.js";
import { Origin, roleWritten } from "../core/origin.js";
import { type BodyId, InstanceKey } from "../core/key.js";
import type { Taken } from "../core/place.js";
import { Run } from "../core/run.js";
import type { SlotId } from "../core/slot.js";
import { is, type mut, type uint32 } from "../platform/core.js";
import { type List, popRow, rowAt, rowCount } from "../platform/list.js";
import type { DirectCall, KnownBody, TypedExpression, ValueCall } from "../typing/expressions.js";
import { Selected } from "../typing/targets.js";
import type { TypeId } from "../types/type-rows.js";
import type { Frame } from "./frame.js";
import { resultOfExpression } from "./values.js";

export function argumentsOf(frame: mut<Frame>, count: uint32, values: mut<List<Taken | null>>): Run<Taken> | null {
    const first = rowCount(values) - count;
    let inputs = new IdList<Taken>();
    for (let i: uint32 = 0; i < count; i += 1) {
        const value: Taken | null = rowAt(values, first + i);
        if (value !== null) inputs.append(frame.builder.rows.taken.add(value));
    }
    while (rowCount(values) > first) popRow(values);
    if (inputs.count() !== count) return null;
    return frame.builder.rows.pool.run(inputs);
}

// Only the symbolic body reads a required value this way. A closed body has the answer.
export function required(frame: mut<Frame>, row: TypedExpression, target: EvaluationTarget): SlotId | null {
    const result = resultOfExpression(frame, row.type);
    frame.emit(new Origin(row.node, roleWritten), new Call(result, target, new Run<Taken>(0, 0)));
    return result;
}

// The last count values are this call's arguments, already evaluated in source order.
// A call past an input that never returns has no operation.
export function invoke(frame: mut<Frame>, row: TypedExpression, call: DirectCall,
    values: mut<List<Taken | null>>): SlotId | null {
    const run = argumentsOf(frame, call.count, values);
    if (run === null) return null;
    const mode = frame.targets.resultAccess(call.target);
    const scope = frame.scope();
    const result = mode.owned() ? resultOfExpression(frame, row.type) : frame.builder.loan(row.type, mode, scope);
    const target = frame.targets.target(call.target);
    frame.emit(new Origin(row.node, roleWritten), new Call(result, target, run));
    return result;
}

function bodyOf(frame: Frame, known: KnownBody | null): BodyId | null {
    if (known === null) return null;
    if (!is<Selected>(known)) return frame.closure(known);
    // An external operation has no body.
    const target = frame.targets.target(known);
    return is<Id<InstanceKey>>(target) ? target : null;
}

// The function lies below the arguments.
export function invokeValue(frame: mut<Frame>, row: TypedExpression, type: TypeId, call: ValueCall,
    values: mut<List<Taken | null>>): SlotId | null {
    const run = argumentsOf(frame, call.count, values);
    const callee = popRow(values);
    if (run === null || callee === null) return null;
    const mode = frame.targets.output(type);
    const scope = frame.scope();
    const result = mode.owned() ? resultOfExpression(frame, row.type) : frame.builder.loan(row.type, mode, scope);
    const target = new ValueTarget(callee, bodyOf(frame, call.known));
    frame.emit(new Origin(row.node, roleWritten), new Call(result, target, run));
    return result;
}
