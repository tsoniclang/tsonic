import { Id } from "../base/id.js";
import { InterfaceBuild } from "../core/build.js";
import { Origin, roleWritten } from "../core/origin.js";
import type { Taken } from "../core/place.js";
import { Slot } from "../core/slot.js";
import { Error, is, type mut } from "../platform/core.js";
import type { TypeId } from "../types/type-rows.js";
import type { TypedExpression } from "../typing/expressions.js";
import type { Frame } from "./frame.js";

// The object itself or a loan of it, seen through the interface that is the type of the row.
export function show(frame: mut<Frame>, row: TypedExpression, from: TypeId, value: Taken | null): Taken | null {
    if (value === null) return null;
    if (!is<Id<Slot>>(value)) throw new Error("An object is never a constant");
    const access = frame.builder.rows.slots.at(value).content;
    if (access.mutable()) throw new Error("Cannot change an object through a new interface value");
    const scope = frame.scope();
    const result = access.owned() ? frame.temporary(row.type) : frame.builder.loan(row.type, access, scope);
    const delivery = frame.targets.delivery(from, row.type);
    frame.emit(new Origin(row.node, roleWritten), new InterfaceBuild(result, delivery, value, access));
    return result;
}
