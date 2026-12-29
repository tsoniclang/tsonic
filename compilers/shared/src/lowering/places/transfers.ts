import {
    type Point,
    Acquire as AcquirePhase,
    Observe as ObservePhase,
    ProofOnly,
} from "../../core/bodies/structure.js";

import { Id } from "../../base/identity/id.js";
import { Origin, roleArgument, roleImplicitCopy, roleReceiver, roleTransfer } from "../../core/storage/origin.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { Borrow, Copy, Move } from "../../core/operations/transfer.js";
import { is, type ImplicitlyCopyable, type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { Input, type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { Frame } from "../frame/frame.js";
import { through } from "./places.js";

export function read(
    frame: mut<Frame>,
    node: NodeId,
    place: PlaceId,
    mode: PassingMode,
    loan: AcquirePhase | ProofOnly,
): SlotId {
    const type = frame.builder.rows.places.at(place).type;
    return access(frame, node, place, new Input(type, mode), loan).slot;
}

export class Viewed implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly at: Point;

    constructor(slot: SlotId, at: Point) {
        this.slot = slot;
        this.at = at;
    }
}

export function copied(frame: mut<Frame>, node: NodeId, place: PlaceId): Viewed {
    const at = frame.builder.point(new ObservePhase());
    const type = frame.builder.rows.places.at(place).type;
    const result = frame.temporary(type);
    frame.emitAt(new Origin(node, roleImplicitCopy), new Copy(result, place), at);
    return new Viewed(result, at);
}

export function viewed(frame: mut<Frame>, node: NodeId, place: PlaceId, mode: PassingMode, view: TypeId): Viewed {
    return access(frame, node, place, new Input(view, mode), new AcquirePhase());
}

// A loan for change can give the place another arm.
function access(
    frame: mut<Frame>,
    node: NodeId,
    place: PlaceId,
    input: Input,
    loan: ObservePhase | AcquirePhase | ProofOnly,
): Viewed {
    const mode = input.access;
    if (mode.owned()) {
        return copied(frame, node, place);
    }
    const at = frame.builder.point(loan);
    const type = frame.builder.rows.places.at(place).type;
    const scope = frame.scope();
    const result = frame.builder.loan(type, mode, scope);
    const receiver = frame.targets.receiver(node);
    const site = receiver === null ? new Origin(node, roleArgument) : new Origin(receiver, roleReceiver);
    frame.emitAt(site, new Borrow(result, place, mode, mode.mutable() ? type : input.type), at);
    return new Viewed(result, at);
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
    frame.emit(origin, new Copy(result, place), new ObservePhase());
}

// A null mode requests the original temporary, for a later place projection.
export function deliver(
    frame: mut<Frame>,
    node: NodeId,
    value: Taken | null,
    mode: PassingMode | null,
    loan: ObservePhase | ProofOnly,
): Taken | null {
    if (mode === null || !is<Id<Slot>>(value)) {
        return value;
    }
    return deliverSlot(frame, node, value, mode, loan);
}

export function deliverSlot(
    frame: mut<Frame>,
    node: NodeId,
    value: SlotId,
    mode: PassingMode,
    loan: ObservePhase | ProofOnly,
): SlotId {
    const content: PassingMode = frame.builder.rows.slots.at(value).content;
    if (content.same(mode)) {
        return value;
    }
    const place = through(frame, value);
    const type = frame.builder.rows.places.at(place).type;
    return access(frame, node, place, new Input(type, mode), loan).slot;
}
