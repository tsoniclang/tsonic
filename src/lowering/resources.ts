import { BuiltInTarget, Call } from "../core/call.js";
import { Origin, roleWritten } from "../core/origin.js";
import type { Taken } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import type { mut } from "../platform/core.js";
import type { List } from "../platform/list.js";
import type { ResourceCall, TypedExpression } from "../typing/expressions.js";
import { argumentsOf } from "./calls.js";
import type { Frame } from "./frame.js";
import { resultOfExpression } from "./values.js";

export function operate(frame: mut<Frame>, row: TypedExpression, call: ResourceCall, values: mut<List<Taken | null>>): SlotId | null {
    const run = argumentsOf(frame, call.count, values);
    if (run === null) return null;
    const scope = frame.scope();
    const result = call.operation.effect.lends ? frame.builder.loan(row.type, call.operation.inputs.at(0), scope)
        : resultOfExpression(frame, row.type);
    const target = new BuiltInTarget(call.operation, call.type);
    frame.emit(new Origin(row.node, roleWritten), new Call(result, target, run));
    return result;
}
