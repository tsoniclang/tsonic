import { Await, Start, Yield } from "../core/control.js";
import { Origin, roleSuspension, roleWritten } from "../core/origin.js";
import type { Taken } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import type { mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import type { TypedRows } from "../typing/body.js";
import type { TypedExpression } from "../typing/expressions.js";
import type { Yielding } from "../typing/statements.js";
import type { Frame } from "./frame.js";
import { widen } from "./unions.js";
import { resultOfExpression } from "./values.js";

// A generator owns its inputs and waits until somebody asks for the first value.
export function start(frame: mut<Frame>, generator: NodeId | null): void {
    if (generator !== null) frame.emit(new Origin(generator, roleSuspension), new Start());
}

export function wait(frame: mut<Frame>, row: TypedExpression, task: Taken | null): SlotId | null {
    if (task === null) return null;
    const result = resultOfExpression(frame, row.type);
    frame.emit(new Origin(row.node, roleWritten), new Await(result, task));
    return result;
}

export function give(frame: mut<Frame>, rows: TypedRows, node: NodeId, action: Yielding, given: Taken | null): void {
    const source = rows.expressions.at(action.value);
    const value = widen(frame, source, source.type, action.element, given);
    if (value !== null) frame.emit(new Origin(node, roleWritten), new Yield(value));
}
