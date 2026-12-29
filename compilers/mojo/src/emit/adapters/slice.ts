import { Id } from "@base/identity/id";
import type { Call } from "@core/operations/call";
import type { OperationId } from "@core/operations/operation";
import type { Split } from "@core/operations/split";
import type { Constant } from "@core/storage/constant";
import { Error, is, type mut } from "@platform/core";
import { runtimeFirstpart, runtimePartbounds, runtimeSafepart } from "../../runtime/catalog.js";
import { Binding } from "../../tree/binding.js";
import { Inferred } from "../../tree/statement.js";
import { type ExpressionId, member, reference } from "../frame/expression.js";
import { type Frame, Result } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import { give, input, inputType, operand, taken } from "../slots/operand.js";
import type { Variables } from "../slots/variable.js";
import { runtimeCall2, runtimeCall3 } from "./apply.js";
import { deviceResult } from "./numeric.js";
import { counted, viewed } from "./view.js";

// Keep the span once, with its original access. Only the count and
// endpoints enter the check. Both endpoints are zero on failure.
function keepView(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    const binding = frame.link.tree.bindings.add(new Binding(null));
    frame.statement(new Inferred(binding, value, false));
    return reference(frame.link.tree, binding);
}

export function devicePart(frame: mut<Frame>, source: Source, id: OperationId, operation: Call): ExpressionId {
    const type = inputType(source, operation, 0);
    const place = input(frame, source, operation, 0);
    const start = input(frame, source, operation, 1);
    const end = operation.inputs.count === 2 ? null : input(frame, source, operation, 2);
    const both = viewed(frame.link, type, place);
    const view = keepView(frame, both);
    const count = counted(frame.link, view);
    const check = runtimeCall3(frame.link, runtimePartbounds, start, end === null ? count : end, count);
    const range = deviceResult(frame, source, id, check, 1);
    return runtimeCall2(frame.link, runtimeSafepart, view, range);
}

// The same check on [at, count) makes *both* halves empty on failure.
export function deviceSplit(
    frame: mut<Frame>,
    source: Source,
    variables: Variables,
    id: OperationId,
    operation: Split,
): void {
    const slot = operation.source;
    if (is<Id<Constant>>(slot)) {
        throw new Error("A constant is not taken apart");
    }
    const type = source.slot(slot).type;
    const value = taken(frame, source, slot);
    const at = operand(frame, source, operation.at);
    const both = viewed(frame.link, type, value);
    const view = keepView(frame, both);
    const count = counted(frame.link, view);
    const check = runtimeCall3(frame.link, runtimePartbounds, at, count, count);
    const range = deviceResult(frame, source, id, check, 1);
    const start = member(frame.link.tree, range, "start");
    const low = runtimeCall2(frame.link, runtimeFirstpart, view, start);
    give(frame, source, variables, operation.first, new Result(low, false));
    const high = runtimeCall2(frame.link, runtimeSafepart, view, range);
    give(frame, source, variables, operation.second, new Result(high, false));
}
