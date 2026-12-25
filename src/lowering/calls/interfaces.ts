import { Id } from "../../base/identity/id.js";
import { InterfaceBuild } from "../../core/operations/build.js";
import type { ConstantId } from "../../core/storage/constant.js";
import { Origin, roleArgument, roleWritten } from "../../core/storage/origin.js";
import type { Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Error, is, type mut } from "../../platform/core.js";
import type { PassingMode, TypeId } from "../../types/rows/type-rows.js";
import type { TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";
import { install, stored } from "../values/values.js";

// The value of a constant that the interface value owns, or a loan of the constant.
function held(frame: mut<Frame>, row: TypedExpression, type: TypeId, value: ConstantId, mode: PassingMode): SlotId {
    if (!mode.owned()) return stored(frame, row.node, type, value);
    const slot = frame.temporary(type);
    install(frame, new Origin(row.node, roleArgument), slot, value);
    return slot;
}

// The object itself or a loan of it, seen through the interface that is the type of the row.
export function show(frame: mut<Frame>, row: TypedExpression, from: TypeId, value: Taken | null, mode: PassingMode): Taken | null {
    if (value === null) return null;
    const object = is<Id<Slot>>(value) ? value : held(frame, row, from, value, mode);
    const access = frame.builder.rows.slots.at(object).content;
    if (access.mutable()) throw new Error("Cannot change an object through a new interface value");
    const scope = frame.scope();
    const result = access.owned() ? frame.temporary(row.type) : frame.builder.loan(row.type, access, scope);
    const delivery = frame.targets.delivery(from, row.type);
    frame.emit(new Origin(row.node, roleWritten), new InterfaceBuild(result, delivery, object, access));
    return result;
}
