/** [lld]
 * Owns: `Place`, the union `Step`, `Operand`, `Taken`
 * Excludes: whether an access is allowed
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { type owned, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { ConstantId } from "./constant.js";
import type { ModuleConstantId } from "./key.js";
import type { Run, BodyPool } from "./run.js";
import { type SlotId } from "./slot.js";

export class FieldStep implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly type: TypeId;

    constructor(position: uint32, type: TypeId) {
        design();
    }
}

export class ElementStep implements ImplicitlyCopyable {
    readonly index: SlotId | ConstantId;
    readonly type: TypeId;

    readonly bound: uint32 | null;

    constructor(index: SlotId | ConstantId, type: TypeId, bound: uint32 | null) {
        design();
    }
}

export class ArmStep implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export class TargetStep implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export class MemberField implements ImplicitlyCopyable {
    readonly member: TypeId;
    readonly position: uint32 | null;

    constructor(member: TypeId, position: uint32 | null) {
        design();
    }
}

export class SharedStep implements ImplicitlyCopyable {
    readonly name: string;
    readonly type: TypeId;
    readonly fields: Run<MemberField, BodyPool>;

    constructor(name: owned<string>, type: TypeId, fields: Run<MemberField, BodyPool>) {
        design();
    }
}

export type Step = FieldStep | SharedStep | ElementStep | ArmStep | TargetStep;

export function stepType(step: Step): TypeId {
    design();
}

export function selector(step: Step): SlotId | null {
    design();
}

export type PlaceRoot = SlotId | ModuleConstantId;

export class Place implements ImplicitlyCopyable {
    readonly root: PlaceRoot;
    readonly steps: Run<Step, BodyPool>;
    readonly type: TypeId;

    constructor(root: PlaceRoot, steps: Run<Step, BodyPool>, type: TypeId) {
        design();
    }
}

export type PlaceId = Id<Place>;

export type Operand = PlaceId | ConstantId;
export type Taken = SlotId | ConstantId;
