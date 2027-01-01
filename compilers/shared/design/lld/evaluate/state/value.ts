/** [lld]
 * Owns: the unions `Value` and `Location`, `Cell`
 * Excludes: storage
 */

import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { ClosureId, DeliveryId, ExternalId, InstanceId } from "../../core/storage/key.js";
import { move, type owned, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import type { Fault } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Scalar } from "../../types/domains/value.js";

export class ObjectMark implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type ObjectId = Id<ObjectMark>;

export class TrailMark implements ImplicitlyCopyable {
    constructor() {
        design();
    }
}

export type TrailId = Id<TrailMark>;

export class CellPlace implements ImplicitlyCopyable {
    readonly object: ObjectId;
    readonly position: uint32;

    constructor(object: ObjectId, position: uint32) {
        design();
    }
}

export class ConstantPlace implements ImplicitlyCopyable {
    readonly constant: ConstantId;

    constructor(constant: ConstantId) {
        design();
    }
}

export class ZeroPlace implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) {
        design();
    }
}

export type Whole = CellPlace | ConstantPlace | ZeroPlace;

export class SlicePlace implements ImplicitlyCopyable {
    readonly whole: Whole;
    readonly start: uint32;
    readonly count: uint32;

    constructor(whole: Whole, start: uint32, count: uint32) {
        design();
    }
}

export type Location = Whole | SlicePlace;

export class TextValue implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: owned<string>) {
        design();
    }
}

export class FunctionValue implements ImplicitlyCopyable {
    readonly target: InstanceId | ClosureId | ExternalId;
    readonly environment: ObjectId | null;

    constructor(target: InstanceId | ClosureId | ExternalId, environment: ObjectId | null) {
        design();
    }
}

export class ShownValue implements ImplicitlyCopyable {
    readonly delivery: DeliveryId;
    readonly inside: Location;
    readonly owner: boolean;

    constructor(delivery: DeliveryId, inside: Location, owner: boolean) {
        design();
    }
}

export class ErrorValue implements ImplicitlyCopyable {
    readonly fault: Fault;
    readonly text: string;
    readonly trail: TrailId | null;

    constructor(fault: Fault, text: owned<string>, trail: TrailId | null) {
        design();
    }
}

export type Value = Scalar | TextValue | ObjectId | FunctionValue | ShownValue | ErrorValue | Location;

export function placeOf(value: Value | null): Location | null {
    design();
}

export class Cell implements ImplicitlyCopyable {
    readonly value: Value | null;
    readonly arm: TypeId | null;

    constructor(value: owned<Value | null>, arm: TypeId | null) {
        this.value = move(value);
        this.arm = arm;
    }
}

export const emptyCell = new Cell(null, null);

export function emptied(cell: Cell): Cell {
    design();
}

export function plainCell(value: owned<Value>): Cell {
    design();
}
