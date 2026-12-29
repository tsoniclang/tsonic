import { type Bound, through } from "@core/operations/compute";
import type { OperationId } from "@core/operations/operation";
import type { mut } from "@platform/core";
import { runtimeCheckindex, runtimeSplitcheck } from "../../runtime/catalog.js";
import { Evaluate } from "../../tree/statement.js";
import { runtimeCall3 } from "../adapters/apply.js";
import { deviceBound } from "../adapters/checks.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { operand } from "../slots/operand.js";

// checkindex(i, UInt32(len(xs)), place), before the element is used.
export function bound(frame: mut<Frame>, source: Source, id: OperationId, operation: Bound): void {
    const index = operand(frame, source, operation.index);
    const length = operand(frame, source, operation.length);
    if (!operation.check(frame.link.test)) {
        return;
    }
    if (frame.link.gpu.device !== null) {
        return deviceBound(frame, source, id, index, length);
    }
    const inclusive = operation.comparison.same(through);
    const site = frame.link.place(source.code.body.row(id).origin);
    const check = runtimeCall3(frame.link, inclusive ? runtimeSplitcheck : runtimeCheckindex, index, length, site);
    frame.statement(new Evaluate(check, true));
}
