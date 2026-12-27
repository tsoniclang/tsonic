import { Id } from "../../base/identity/id.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { is, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { ConstantId } from "./constant.js";
import type { ModuleConstantId } from "./key.js";
import type { Run } from "./run.js";
import { Slot, type SlotId } from "./slot.js";

// Each step carries the type that results from it.

// The field at this position of its class.
export class FieldStep implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly type: TypeId;

    constructor(position: uint32, type: TypeId) {
        this.position = position;
        this.type = type;
    }
}

// The index was checked by a `Bound` or is known to be valid.
export class ElementStep implements ImplicitlyCopyable {
    readonly index: SlotId | ConstantId;
    readonly type: TypeId;

    // Position of the Bound operation in this body, absent for a statically valid index.
    readonly bound: uint32 | null;

    constructor(index: SlotId | ConstantId, type: TypeId, bound: uint32 | null) {
        this.bound = bound;
        this.index = index;
        this.type = type;
    }
}

// The key or the value of an entry of a map. `Find` or a loop has found the entry.
export class EntryStep implements ImplicitlyCopyable {
    readonly entry: SlotId;
    readonly key: boolean;
    readonly type: TypeId;

    constructor(entry: SlotId, key: boolean, type: TypeId) {
        this.entry = entry;
        this.key = key;
        this.type = type;
    }
}

// The payload of the arm with this type. The arm is known to be active.
export class ArmStep implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

// The referent of a loan that a slot or a field holds.
export class TargetStep implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

// The value inside a `Shared` or a guard.
export class PayloadStep implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

// Where one member of a union has the field. The position is null if only an instance knows it.
export class MemberField implements ImplicitlyCopyable {
    readonly member: TypeId;
    readonly position: uint32 | null;

    constructor(member: TypeId, position: uint32 | null) {
        this.member = member;
        this.position = position;
    }
}

// The field with this name in the member that is active. All members that are left at this place have it, with one type.
export class SharedStep implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: TypeId;
    readonly fields: Run<MemberField>;

    constructor(name: string, type: TypeId, fields: Run<MemberField>) {
        this.name = name;
        this.type = type;
        this.fields = fields;
    }
}

export type Step = FieldStep | SharedStep | ElementStep | EntryStep | ArmStep | TargetStep | PayloadStep;

export function stepType(step: Step): TypeId {
    if (is<FieldStep>(step)) return step.type;
    if (is<SharedStep>(step)) return step.type;
    if (is<ElementStep>(step)) return step.type;
    if (is<ArmStep>(step)) return step.type;
    if (is<EntryStep>(step)) return step.type;
    return is<TargetStep>(step) ? step.type : step.type;
}

// The slot that says which part of the place it is.
export function selector(step: Step): SlotId | null {
    if (is<EntryStep>(step)) return step.entry;
    if (!is<ElementStep>(step)) return null;
    const index = step.index;
    return is<Id<Slot>>(index) ? index : null;
}

export type PlaceRoot = SlotId | ModuleConstantId;

export class Place implements ImplicitlyCopyable {
    readonly root: PlaceRoot;
    readonly steps: Run<Step>;
    readonly type: TypeId;

    constructor(root: PlaceRoot, steps: Run<Step>, type: TypeId) {
        this.root = root;
        this.steps = steps;
        this.type = type;
    }
}

export type PlaceId = Id<Place>;

// An operation reads an operand. It takes over what it is given as `Taken`: then the slot is a temporary.
export type Operand = PlaceId | ConstantId;
export type Taken = SlotId | ConstantId;
