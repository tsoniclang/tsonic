import type { Id } from "../base/id.js";
import type { TypeId } from "../types/type-rows.js";
import { is, type ImplicitlyCopyable, type uint32 } from "../platform/core.js";
import type { ConstantId } from "./constant.js";
import type { ModuleConstantId } from "./key.js";
import type { Run } from "./run.js";
import type { SlotId } from "./slot.js";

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

    constructor(index: SlotId | ConstantId, type: TypeId) {
        this.index = index;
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

export type Step = FieldStep | ElementStep | ArmStep | TargetStep | PayloadStep;

export function stepType(step: Step): TypeId {
    if (is<FieldStep>(step)) return step.type;
    if (is<ElementStep>(step)) return step.type;
    if (is<ArmStep>(step)) return step.type;
    return is<TargetStep>(step) ? step.type : step.type;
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
