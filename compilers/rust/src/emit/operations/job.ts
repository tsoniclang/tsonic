import { is } from "@platform/core";
import { rowAt, rowCount } from "@platform/list";
import { ArrowForm } from "../../tree/type.js";
import { FunctionValue } from "../../tree/expression.js";

import type { mut, uint32 } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Invocation, CallbackSupplier } from "@program/targets/control/bodies";

export function jobAt(frame: mut<Frame>, call: Invocation, input: uint32, value: ExpressionId): ExpressionId {
    if (input >= rowCount(call.suppliers)) return value;
    const suppliers = rowAt(call.suppliers, input);
    if (suppliers === null || rowCount(suppliers) !== 1) return value;
    return jobAdapter(frame, rowAt(suppliers, 0), value);
}

export function jobAdapter(frame: mut<Frame>, supplier: CallbackSupplier, value: ExpressionId): ExpressionId {
    const item = frame.link.tree.expressions.at(value);
    if (!is<FunctionValue>(item) || supplier.callExecutor || supplier.endExecutor) return value;
    if (!frame.link.layout.environments.bounded(supplier.invocation)) return value;
    const form = new ArrowForm(false, "job", false, false, false);
    return frame.expression(new FunctionValue(item.alias, item.path, item.arity, item.effect, form));
}
