import { readView, valueOf, descriptor, subject } from "../types/receiver.js";
import { requirePlace, runtimeCall } from "../adapters/apply.js";
import { Error, is, type uint32, type mut } from "@platform/core";
import { kindCallable, kindSlice } from "@types/domains/domains";
import { CallSignature } from "@core/storage/signature";
import { runtimeNewobject, runtimeObjectof, runtimeViewobject } from "../../runtime/catalog.js";
import { counted } from "../adapters/view.js";
import { invoke, member, binary, integer, type ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import { IdList } from "@base/identity/list";
import { Choice, type Expression } from "../../tree/expression.js";
import type { Invocation, DispatchSlot } from "@program/targets/control/bodies";
import type { TypeId } from "@types/rows/type-rows";
import { Id } from "@base/identity/id";
import type { DeliveryKey } from "@core/storage/key";
import { rowAt, rowCount } from "@platform/list";
import { operatorEqual } from "../../tree/operator.js";
import { codeName, countName } from "../types/dispatch.js";
import { objectName } from "../types/environment.js";
import type { DeliveryId } from "@core/storage/key";

// An owned class moves into an object of the heap. A read one stays where it is, and the view holds its address.
export function view(frame: mut<Frame>, delivery: DeliveryId, value: ExpressionId, owned: boolean): ExpressionId {
    const row = frame.link.program.delivery(delivery);
    const slice = frame.link.program.types.kind(row.concrete).same(kindSlice);
    const kept = slice && frame.link.names.callables.receivers(row.seen) === 0 ? frame.temporary(value, false) : value;
    if (slice || frame.link.names.callables.receivers(row.seen) !== 0) {
        return viewAs(frame, delivery, row.seen, kept, slice);
    }
    const own = owned && frame.link.names.callables.owns(delivery);
    return objectView(frame, delivery, row.seen, kept, own);
}

function viewAs(
    frame: mut<Frame>,
    delivery: DeliveryId,
    target: TypeId,
    value: ExpressionId,
    slice: boolean,
): ExpressionId {
    const number = frame.link.names.callables.delivery(delivery);
    if (frame.link.names.callables.receivers(target) !== 0) {
        if (!slice) {
            requirePlace(frame.link, value);
        }
        const concrete = frame.link.program.delivery(delivery).concrete;
        return readView(frame.link, target, number, value, concrete);
    }
    if (slice) {
        const object = runtimeCall(frame.link, runtimeViewobject, value);
        const count = counted(frame.link, value);
        return valueOf(frame.link, target, number, object, count);
    }
    return objectView(frame, delivery, target, value, false);
}

function objectView(
    frame: mut<Frame>,
    delivery: DeliveryId,
    target: TypeId,
    value: ExpressionId,
    own: boolean,
): ExpressionId {
    const number = frame.link.names.callables.delivery(delivery);
    const object = runtimeCall(frame.link, own ? runtimeNewobject : runtimeObjectof, value);
    return valueOf(frame.link, target, number, object, null);
}

export function convertView(frame: mut<Frame>, source: TypeId, target: TypeId, value: ExpressionId): ExpressionId {
    const arms = frame.link.names.callables.receivers(source);
    if (arms === 0) {
        const callable = frame.link.program.types.kind(source).same(kindCallable);
        const payload = !callable || frame.link.layout.functionObject(source);
        const kept = payload ? frame.temporary(value, false) : value;
        const code = member(frame.link.tree, kept, codeName);
        const object = payload ? member(frame.link.tree, kept, objectName) : null;
        const count = frame.link.layout.views.counts(source) ? member(frame.link.tree, kept, countName) : null;
        return descriptor(frame.link, target, code, object, count);
    }
    const kept = frame.temporary(value, false);
    const rows = frame.link.names.callables.of(source);
    let result: ExpressionId | null = null;
    for (let i: uint32 = 0; i < rowCount(rows); i += 1) {
        const row = rowAt(rows, i);
        const delivery = row.target;
        if (!is<Id<DeliveryKey>>(delivery)) {
            throw new Error("An interface receiver needs a delivery");
        }
        const concrete = frame.link.program.delivery(delivery).concrete;
        const slice = frame.link.program.types.kind(concrete).same(kindSlice);
        const item = subject(frame.link, kept, arms, row.number, concrete);
        const one = viewAs(frame, delivery, target, item, slice);
        if (result === null) {
            result = one;
        } else {
            const code = member(frame.link.tree, kept, codeName);
            const number = integer(frame.link.tree, row.number);
            const selected = binary(frame.link.tree, operatorEqual, code, number);
            result = frame.link.tree.addExpression(new Choice(selected, one, result));
        }
    }
    if (result === null) {
        throw new Error("A read view needs a receiver");
    }
    return result;
}

export function viewCall(
    frame: mut<Frame>,
    call: Invocation,
    values: IdList<Expression>,
    target: DispatchSlot,
): ExpressionId | null {
    const signature = call.signature;
    if (!is<CallSignature>(signature)) {
        throw new Error("Expected an interface method");
    }
    const first = frame.link.program.at(signature.inputs, 0);
    const type = frame.link.program.input(first).type;
    const name = frame.link.names.methods.requirement(type, target.position);
    const method = member(frame.link.tree, values.at(0), name);
    let inputs = new IdList<Expression>();
    for (let i: uint32 = 1; i < values.count(); i += 1) {
        inputs.append(values.at(i));
    }
    return invoke(frame.link.tree, method, inputs);
}
