import { IdList } from "../../base/identity/list.js";
import { BuiltInTarget, Call } from "../../core/operations/call.js";
import { builtError, builtNativeError } from "../../types/builtins/operations.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Taken } from "../../core/storage/place.js";
import type { mut } from "../../platform/core.js";
import type { TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "./frame.js";

export function createError(frame: mut<Frame>, row: TypedExpression, source: Taken | null, native: boolean): SlotId | null {
    if (source === null) return null;
    let inputs = new IdList<Taken>();
    inputs.append(frame.builder.rows.taken.add(source));
    const run = frame.builder.rows.pool.run(inputs);
    const result = frame.temporary(row.type);
    frame.emit(new Origin(row.node, roleWritten), new Call(result, new BuiltInTarget(native ? builtNativeError : builtError, row.type, null, null), run));
    return result;
}
