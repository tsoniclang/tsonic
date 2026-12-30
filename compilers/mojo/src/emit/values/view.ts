import { readView, valueOf } from "../types/receiver.js";
import { requirePlace, runtimeCall } from "../adapters/apply.js";
import type { uint32, mut } from "@platform/core";
import { kindSlice } from "@types/domains/domains";
import { memberName } from "../../layout/view.js";
import { runtimeNewobject, runtimeObjectof, runtimeViewobject } from "../../runtime/catalog.js";
import { counted } from "../adapters/view.js";
import { invoke, member, type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { Invocation, DispatchSlot } from "@program/targets/control/bodies";
import type { DeliveryId } from "@core/storage/key";

export function view(frame: mut<Frame>, delivery: DeliveryId, value: ExpressionId): ExpressionId {
    const row = frame.link.program.delivery(delivery);
    const number = frame.link.names.callables.delivery(delivery);
    const slice = frame.link.program.types.kind(row.concrete).same(kindSlice);
    if (frame.link.names.callables.receivers(row.seen) !== 0) {
        if (!slice) {
            requirePlace(frame.link, value);
        }
        return readView(frame.link, row.seen, number, value, slice);
    }
    if (slice) {
        const kept = frame.temporary(value, false);
        const object = runtimeCall(frame.link, runtimeViewobject, kept);
        const count = counted(frame.link, kept);
        return valueOf(frame.link, row.seen, number, object, count);
    }
    const own = frame.link.names.callables.owns(delivery);
    const object = runtimeCall(frame.link, own ? runtimeNewobject : runtimeObjectof, value);
    return valueOf(frame.link, row.seen, number, object, null);
}

export function viewCall(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    target: DispatchSlot,
): ExpressionId | null {
    const method = member(frame.link.tree, values.at(0), memberName(target.position));
    let inputs = new IdList<Expression>();
    for (let i: uint32 = 1; i < values.count(); i += 1) {
        inputs.append(values.at(i));
    }
    return invoke(frame.link.tree, method, inputs);
}
