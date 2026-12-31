import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { BindingRef } from "@core/bodies/structure";
import type { Event, Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Address, Stored } from "../frame/address.js";

/** [lld] Represent the location and rights already selected for an operand. A native address holds an evaluated base and key. */
/** [lld] Take the projected field or computed coordinates directly. Use placeAddress only for a location already represented by a home. Retain unstable coordinates before the next operand. */
export function selectPlace(frame: mut<Frame>, source: Source, use: Use, selected: Stored): Address {
    design();
}

/** [lld] Read a binding with no projection or one direct dereference of the same referent. A projection into a part has no whole binding here. */
export function wholeBinding(use: Use): BindingRef | null {
    design();
}

/** [lld] Pass the selected address intact. Only a whole direct object certified for contents-only use can occupy a fresh one-element carrier at a keyed boundary. Its only key is zero. Reference resources such as Error hold the same object at both sides. Inline cells and words retain the selected native address. */
export function keyedLoan(frame: mut<Frame>, source: Source, use: Use, address: Address): Stored {
    design();
}

/** [lld] Apply the access at observe. Copy the required parts, keep backing for Lend, transfer only at handoff for MoveValue and omit the load for SelectOnly. */
/** [lld] Load a value read from a binding in its storage representation and convert to the selected expression type before copying. Keep a place or keyed loan in its native address representation. With takesPlace give the name of a local without a cell. */
export function observe(frame: mut<Frame>, source: Source, use: Use, value: Stored, passLocation: boolean): Stored {
    design();
}

/** [lld] Adapt a complete value from its current representation to an owned home or final destination once. Preserve addresses and nonreturning expressions, and hold the input before inspecting multiple alternatives. */
export function represented(frame: mut<Frame>, source: Source, from: TypeId, target: TypeId, value: Stored): Stored {
    design();
}

/** [lld] At a non-null Use.save write a shared pending payload with storeSlot or declare a lexical home once, preserving a cell or a key where requested. Return a value read for owned storage, the original base and key for an address. The saved home controls its representation. Widen to the selected owner type here, before any later operand can fail. Load a computed element into a direct read or value slot. Keep both coordinates in a keyed loan slot, and preserve the slot of a saved cell. An unnamed home takes a repeatable loan or copy as an alias instead of a declaration. A use in Frame.direct returns its value without a home if the type has no observable end. */
export function save(frame: mut<Frame>, source: Source, use: Use, value: Stored): Stored {
    design();
}

/** [lld] Whether the consumer has marked this use in Frame.direct with at least this value. */
export function takes(frame: Frame, use: Use, what: uint32): boolean {
    design();
}

/** [lld] Mark in Frame.direct for a consumer that takes the value of an operand whole. */
export const takesValue: uint32 = 1;

/** [lld] The same mark for a CopyValue input whose original can stand for the copy, and for a Lend input whose loan ends with the consumer. */
export const takesOriginal: uint32 = 2;

/** [lld] The same mark for a consumer that reads and writes the place itself, so that a local without a cell needs no pair. */
export const takesPlace: uint32 = 3;

/** [lld] The loan of a whole owned local forbids its replacement, so give its name as a value that can be repeated. */
function lentName(frame: mut<Frame>, source: Source, use: Use, value: Stored): Stored {
    design();
}

/** [lld] Whether the consumer uses this copied or moved value at once and the binding needs no separate end, including when a native loop consumes and closes it. A lent value needs the wider mark, no cell and no location. */
function taken(frame: Frame, source: Source, use: Use, id: BindingRef): boolean {
    design();
}

/** [lld] Whether a value that can be repeated replaces the declaration. A loan always can. A pending payload, an owned home that changes and the name of a moved owner keep theirs. */
function standsFor(frame: Frame, source: Source, use: Use, id: BindingRef, value: Stored): boolean {
    design();
}

/** [lld] Test whether this save is also the pending payload of the named Leave handoff. */
function pendingOperand(frame: Frame, source: Source, use: Use, id: BindingRef): boolean {
    design();
}

/** [lld] Initialize the selected receiver or save once. Use a routine home if the same binding receives the pending transfer. Otherwise reserve an arm save immediately outside the outermost arm. Preserve an already established receiver at the subsequent save. */
export function establish(frame: mut<Frame>, source: Source, use: Use, id: BindingRef, value: Stored): void {
    design();
}

/** [lld] The local of the declaration that is written now, if this operand is its whole initial value and the operation can declare it before its last effect. It is a constant without a cell or a key, of the type of the operand, outside of a conditional arm, and neither the operation nor its observation writes a statement after it. */
export function declaredBy(frame: Frame, source: Source, use: Use, event: Event): BindingRef | null {
    design();
}
