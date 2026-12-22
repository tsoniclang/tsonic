import { Id } from "../base/id.js";
import { type ConstantId, ScalarConstant, TextConstant } from "../core/constant.js";
import { Origin, roleArgument, roleImplicitCopy } from "../core/origin.js";
import type { Operand, PlaceId, Taken } from "../core/place.js";
import { Slot, type SlotId } from "../core/slot.js";
import { Borrow, Copy, Write } from "../core/transfer.js";
import { is, type mut } from "../platform/core.js";
import type { NodeId } from "../syntax/node.js";
import { kindNever, kindVoid } from "../types/domains.js";
import { readPassing, type TypeId } from "../types/type-rows.js";
import type { Scalar } from "../types/value.js";
import type { Frame } from "./frame.js";

export function constant(frame: mut<Frame>, type: TypeId, value: Scalar | string): ConstantId {
    if (is<string>(value)) return frame.constants.add(new TextConstant(value));
    return frame.constants.add(new ScalarConstant(type, value));
}

export function resultOfExpression(frame: mut<Frame>, type: TypeId): SlotId | null {
    const kind = frame.targets.kind(type);
    if (kind.same(kindVoid) || kind.same(kindNever)) return null;
    return frame.temporary(type);
}

export function operand(frame: mut<Frame>, value: Taken): Operand {
    if (is<Id<Slot>>(value)) return frame.builder.place(value);
    return value;
}

export function read(frame: mut<Frame>, node: NodeId, place: PlaceId, lend: boolean): SlotId {
    const type: TypeId = frame.builder.rows.places.at(place).type;
    if (lend) {
        const scope = frame.scope();
        const result = frame.builder.loan(type, readPassing, scope);
        frame.emit(new Origin(node, roleArgument), new Borrow(result, place, readPassing));
        return result;
    }
    const result = frame.temporary(type);
    frame.emit(new Origin(node, roleImplicitCopy), new Copy(result, place, false));
    return result;
}

// Constants already denote stable values. A computed argument lends its own temporary.
export function argument(frame: mut<Frame>, node: NodeId, value: Taken | null): Taken | null {
    if (!is<Id<Slot>>(value)) return value;
    const place = frame.builder.place(value);
    return read(frame, node, place, true);
}

export function install(frame: mut<Frame>, origin: Origin, slot: SlotId | null, value: Taken | null): void {
    if (slot === null || value === null) return;
    const place = frame.builder.place(slot);
    frame.emit(origin, new Write(place, value));
}
