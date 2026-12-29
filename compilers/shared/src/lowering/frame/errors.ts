import { IdList } from "../../base/identity/list.js";
import { Call } from "../../core/operations/call.js";
import { errorError, ErrorAction, MachineTarget, errorNativeError } from "../../core/operations/machine.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Taken } from "../../core/storage/place.js";
import type { mut } from "../../platform/core.js";
import type { TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "./frame.js";

export function createError(
    frame: mut<Frame>,
    row: TypedExpression,
    source: Taken | null,
    native: boolean,
): SlotId | null {
    if (source === null) {
        return null;
    }
    let inputs = new IdList<Taken>();
    inputs.append(frame.builder.rows.taken.add(source));
    const run = frame.builder.rows.pool.run(inputs);
    const result = frame.temporary(row.type);
    const target = new MachineTarget(new ErrorAction(native ? errorNativeError : errorError), row.type);
    frame.emit(new Origin(row.node, roleWritten), new Call(result, target, run));
    return result;
}
