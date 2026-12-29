import {
    Acquire as AcquirePhase,
    Invoke as InvokePhase,
    Observe as ObservePhase,
} from "../../core/bodies/structure.js";
import { Call } from "../../core/operations/call.js";
import { Id } from "../../base/identity/id.js";
import { Origin, roleArgument, roleImplicitCopy, roleReceiver, roleTransfer } from "../../core/storage/origin.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Borrow, Copy, Move } from "../../core/operations/transfer.js";
import { is, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type PassingMode, readPassing, type TypeId } from "../../types/rows/type-rows.js";
import type { Frame } from "../frame/frame.js";
import { through } from "./places.js";

export function read(frame: mut<Frame>, node: NodeId, place: PlaceId, mode: PassingMode): SlotId {
    const type: TypeId = frame.builder.rows.places.at(place).type;
    return viewed(frame, node, place, mode, type);
}

// `view` is what the checker knows of the type here. A loan for change can give the place another arm.
export function viewed(frame: mut<Frame>, node: NodeId, place: PlaceId, mode: PassingMode, view: TypeId): SlotId {
    const type: TypeId = frame.builder.rows.places.at(place).type;
    if (!mode.owned()) {
        const scope = frame.scope();
        const result = frame.builder.loan(type, mode, scope);
        const receiver = frame.targets.receiver(node);
        const site = receiver === null ? new Origin(node, roleArgument) : new Origin(receiver, roleReceiver);
        frame.emit(site, new Borrow(result, place, mode, mode.mutable() ? type : view), new AcquirePhase());
        return result;
    }
    const result = frame.temporary(type);
    frame.emit(new Origin(node, roleImplicitCopy), new Copy(result, place), new ObservePhase());
    return result;
}

export function explicit(frame: mut<Frame>, node: NodeId, place: PlaceId, moving: boolean): SlotId {
    const type: TypeId = frame.builder.rows.places.at(place).type;
    const result = frame.temporary(type);
    transfer(frame, new Origin(node, roleTransfer), place, result, moving);
    return result;
}

export function transfer(frame: mut<Frame>, origin: Origin, place: PlaceId, result: SlotId, moving: boolean): void {
    if (moving) {
        frame.emit(origin, new Move(result, place), new AcquirePhase());
        return;
    }
    const type = frame.builder.rows.slots.at(result).type;
    const target = frame.targets.copy(type);
    if (target === null) {
        frame.emit(origin, new Copy(result, place), new ObservePhase());
        return;
    }
    const input = viewed(frame, origin.node, place, readPassing, type);
    const given = frame.builder.rows.taken.add(input);
    const args = frame.builder.rows.pool.single(given);
    frame.emit(origin, new Call(result, target, args), new InvokePhase());
}

// A null mode requests the original temporary, for a later place projection.
export function deliver(frame: mut<Frame>, node: NodeId, value: Taken | null, mode: PassingMode | null): Taken | null {
    if (mode === null || !is<Id<Slot>>(value)) {
        return value;
    }
    return deliverSlot(frame, node, value, mode);
}

export function deliverSlot(frame: mut<Frame>, node: NodeId, value: SlotId, mode: PassingMode): SlotId {
    const content: PassingMode = frame.builder.rows.slots.at(value).content;
    if (content.same(mode)) {
        return value;
    }
    const place = through(frame, value);
    return read(frame, node, place, mode);
}
