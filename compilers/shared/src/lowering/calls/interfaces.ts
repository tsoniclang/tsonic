import { Convert as ConvertPhase } from "../../core/bodies/structure.js";
import { Id } from "../../base/identity/id.js";
import { InterfaceBuild } from "../../core/operations/build.js";
import { Origin, roleWritten } from "../../core/storage/origin.js";
import type { Taken } from "../../core/storage/place.js";
import { Slot } from "../../core/storage/slot.js";
import { Error, is, type mut } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { TypedExpression } from "../../typing/rows/expressions.js";
import { Viewed } from "../values/values.js";
import type { Frame } from "../frame/frame.js";

// The object itself or a loan of it, seen through the interface that is the type of the row.
export function show(frame: mut<Frame>, row: TypedExpression, from: TypeId, object: Taken | null): Viewed | null {
    if (object === null) {
        return null;
    }
    if (!is<Id<Slot>>(object)) {
        throw new Error("An interface needs its object in a slot");
    }
    const access = frame.builder.rows.slots.at(object).content;
    if (access.mutable()) {
        throw new Error("Cannot change an object through a new interface value");
    }
    const scope = frame.scope();
    const result = access.owned() ? frame.temporary(row.type) : frame.builder.loan(row.type, access, scope, null);
    const delivery = frame.targets.delivery(from, row.type);
    const at = frame.builder.point(new ConvertPhase());
    frame.emitAt(new Origin(row.node, roleWritten), new InterfaceBuild(result, delivery, object, access), at);
    return new Viewed(result, at);
}
