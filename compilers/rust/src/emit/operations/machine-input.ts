import { Id } from "@base/identity/id";
import { ErrorAction, ListAction, MachineTarget, Resize, errorNativeError, listAppend } from "@core/operations/machine";
import { is, type mut, type uint32 } from "@platform/core";
import { Address, type Expression, NativeField } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";

// Append reads the source. A representation copy for Resize reads a fill
// value even when a scalar or a literal arrived without a backing loan.
export function machineValue(
    tree: mut<Tree>,
    target: MachineTarget,
    index: uint32,
    value: Id<Expression>,
): Id<Expression> {
    const op = target.operation;
    if (index === 0 && is<ErrorAction>(op) && errorNativeError.same(op.action)) {
        return tree.expressions.add(new NativeField(value, 0, false));
    }
    if (index !== 2 || !is<ListAction>(op)) {
        return value;
    }
    if (listAppend.same(op.action) || (is<Resize>(op.action) && op.action.clone === null)) {
        return tree.expressions.add(new Address(value, false, true));
    }
    return value;
}
