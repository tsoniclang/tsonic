import { IdList } from "../base/id-list.js";
import { Call } from "../core/call.js";
import { Origin, roleWritten } from "../core/origin.js";
import type { Taken } from "../core/place.js";
import type { SlotId } from "../core/slot.js";
import { type mut, type uint32 } from "../platform/core.js";
import { type List, popRow, rowAt, rowCount } from "../platform/list.js";
import { unwritten } from "../typing/context.js";
import type { DirectCall, TypedExpression } from "../typing/expressions.js";
import type { Frame } from "./frame.js";
import { resultOfExpression } from "./values.js";

export function lends(frame: Frame, row: TypedExpression, call: DirectCall, position: uint32): boolean {
    const access = frame.targets.access(call.target, position);
    if (access.mutable()) return unwritten(row.node);
    return access.read();
}

// The last count values are this call's arguments, already evaluated in source order.
// A call past an input that never returns has no operation.
export function invoke(frame: mut<Frame>, row: TypedExpression, call: DirectCall,
    values: mut<List<Taken | null>>): SlotId | null {
    const first = rowCount(values) - call.count;
    let inputs = new IdList<Taken>();
    for (let i: uint32 = 0; i < call.count; i += 1) {
        const value: Taken | null = rowAt(values, first + i);
        if (value !== null) inputs.append(frame.builder.rows.taken.add(value));
    }
    while (rowCount(values) > first) popRow(values);
    if (inputs.count() !== call.count) return null;
    const result = resultOfExpression(frame, row.type);
    const target = frame.targets.instance(call.target);
    const run = frame.builder.rows.pool.run(inputs);
    frame.emit(new Origin(row.node, roleWritten), new Call(result, target, run));
    return result;
}
