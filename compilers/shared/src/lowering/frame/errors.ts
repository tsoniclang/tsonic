import { Call } from "../../core/operations/call.js";
import { invocation, type Invoked } from "./invocation.js";
import { errorError, ErrorAction, MachineTarget, errorNativeError } from "../../core/operations/machine.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { Taken } from "../../core/storage/place.js";
import type { mut } from "../../platform/core.js";
import type { TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "./frame.js";

export function createError(frame: mut<Frame>, row: TypedExpression, source: Taken | null, native: boolean): Invoked {
    const target = new MachineTarget(new ErrorAction(native ? errorNativeError : errorError), row.type);
    const origin = new Origin(row.node, roleWritten);
    if (source === null) {
        return invocation(frame, origin, target, null);
    }
    const input = frame.builder.rows.taken.add(source);
    const run = frame.builder.rows.pool.single(input);
    const result = frame.temporary(row.type);
    return invocation(frame, origin, new Call(result, target, run), null);
}
