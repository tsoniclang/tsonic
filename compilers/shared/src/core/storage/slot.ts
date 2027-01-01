import { type TypeId, type PassingMode } from "../../types/rows/type-rows.js";
import type { Id } from "../../base/identity/id.js";
import { type owned, type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import type { ScopeId } from "./marks.js";
import type { Origin } from "./origin.js";

// The receiver is input 0.
export class InputSlot implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }
}

export class CaptureSlot implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }
}

export class SlotUse implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) {
        this.label = label;
    }
    same(other: SlotUse): boolean {
        return this.label === other.label;
    }
}

export const localSlot = new SlotUse("local");
// A name that gets its value once, where it is declared.
export const constantSlot = new SlotUse("constant");
export const temporarySlot = new SlotUse("temporary");
export const resultSlot = new SlotUse("result");
// What a loop over values keeps from round to round. A loan in it is certain until its scope ends.
export const loopSlot = new SlotUse("loop");

export type SlotRole = InputSlot | CaptureSlot | SlotUse;

// The name in the source, and the declaration that a finding about the slot points to.
export class SlotName implements ImplicitlyCopyable {
    // Null for an input that has no name of its own in the source, such as one that a pattern takes apart.
    readonly text: string | null;
    readonly origin: Origin;

    constructor(text: owned<string | null>, origin: Origin) {
        this.text = text;
        this.origin = origin;
    }
}

// Storage of one body. It holds a value, or a loan of the mode in `content`. Then `type` is the type of the referent.
export class Slot implements ImplicitlyCopyable {
    readonly role: SlotRole;
    readonly type: TypeId;
    readonly content: PassingMode;
    readonly name: SlotName | null;
    readonly scope: ScopeId;

    constructor(role: SlotRole, type: TypeId, content: PassingMode, name: SlotName | null, scope: ScopeId) {
        this.role = role;
        this.type = type;
        this.content = content;
        this.name = name;
        this.scope = scope;
    }
}

export type SlotId = Id<Slot>;

export function isLoop(slot: Slot): boolean {
    const role = slot.role;
    return is<SlotUse>(role) && role.same(loopSlot);
}

export function isLocal(slot: Slot): boolean {
    const role = slot.role;
    return is<SlotUse>(role) && (role.same(localSlot) || role.same(constantSlot));
}

// Whether a return can name the slot.
export function isResult(slot: Slot): boolean {
    const role = slot.role;
    return is<SlotUse>(role) && role.same(resultSlot);
}

// Whether it holds a value that no name keeps.
export function isTemporary(slot: Slot): boolean {
    const role = slot.role;
    return is<SlotUse>(role) && role.same(temporarySlot);
}
