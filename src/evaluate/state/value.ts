import type { Id } from "../../base/identity/id.js";
import type { ConstantId } from "../../core/storage/constant.js";
import type { ClosureId, DeliveryId, ExternalId, InstanceId } from "../../core/storage/key.js";
import type { PatternText } from "../../patterns/pattern.js";
import { type ImplicitlyCopyable, is, type uint32 } from "../../platform/core.js";
import type { Fault } from "../../types/domains/operators.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Scalar } from "../../types/domains/value.js";

// Names an object: cells that can be lent one by one.
export class ObjectMark implements ImplicitlyCopyable {
    constructor() {}
}

export type ObjectId = Id<ObjectMark>;

// Names the trail of an error.
export class TrailMark implements ImplicitlyCopyable {
    constructor() {}
}

export type TrailId = Id<TrailMark>;

export class CellPlace implements ImplicitlyCopyable {
    readonly object: ObjectId;
    readonly position: uint32;

    constructor(object: ObjectId, position: uint32) {
        this.object = object;
        this.position = position;
    }
}

// A module constant, or a part of it.
export class ConstantPlace implements ImplicitlyCopyable {
    readonly constant: ConstantId;

    constructor(constant: ConstantId) { this.constant = constant; }
}

// An element of a module constant that the constant does not list.
export class ZeroPlace implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

export type Whole = CellPlace | ConstantPlace | ZeroPlace;

// A part of the elements of an array or a list.
export class SlicePlace implements ImplicitlyCopyable {
    readonly whole: Whole;
    readonly start: uint32;
    readonly count: uint32;

    constructor(whole: Whole, start: uint32, count: uint32) {
        this.whole = whole;
        this.start = start;
        this.count = count;
    }
}

export type Location = Whole | SlicePlace;

export class TextValue implements ImplicitlyCopyable {
    readonly text: string;

    constructor(text: string) { this.text = text; }
}

// No evaluation asks what it matches.
export class PatternValue implements ImplicitlyCopyable {
    readonly pattern: PatternText;

    constructor(pattern: PatternText) { this.pattern = pattern; }
}

// A place in a text, as an offset in the units of `platform/strings`.
export class PositionValue implements ImplicitlyCopyable {
    readonly text: string;
    readonly offset: uint32;

    constructor(text: string, offset: uint32) {
        this.text = text;
        this.offset = offset;
    }
}

// The entry of a map or a set at this position, or none.
export class EntryValue implements ImplicitlyCopyable {
    readonly position: uint32 | null;

    constructor(position: uint32 | null) { this.position = position; }
}

export class FunctionValue implements ImplicitlyCopyable {
    readonly target: InstanceId | ClosureId | ExternalId;
    // The captures of a closure, in their order.
    readonly environment: ObjectId | null;

    constructor(target: InstanceId | ClosureId | ExternalId, environment: ObjectId | null) {
        this.target = target;
        this.environment = environment;
    }
}

// A value of a class that is seen through an interface. If it does not own the value, it is a loan.
export class ShownValue implements ImplicitlyCopyable {
    readonly delivery: DeliveryId;
    readonly inside: Location;
    readonly owner: boolean;

    constructor(delivery: DeliveryId, inside: Location, owner: boolean) {
        this.delivery = delivery;
        this.inside = inside;
        this.owner = owner;
    }
}

export class ErrorValue implements ImplicitlyCopyable {
    readonly fault: Fault;
    readonly text: string;
    // Where it was thrown for the first time.
    readonly trail: TrailId | null;

    constructor(fault: Fault, text: string, trail: TrailId | null) {
        this.fault = fault;
        this.text = text;
        this.trail = trail;
    }
}

export type Value = Scalar | TextValue | PatternValue | PositionValue | EntryValue | ObjectId | FunctionValue | ShownValue | ErrorValue | Location;

// What a loan refers to, or null if the value is no loan.
export function placeOf(value: Value | null): Location | null {
    return is<CellPlace | ConstantPlace | ZeroPlace | SlicePlace>(value) ? value : null;
}

// `arm` is the active arm if the type is a union. With a loan it is the arm as which the referent is seen.
export class Cell implements ImplicitlyCopyable {
    readonly value: Value | null;
    readonly arm: TypeId | null;

    constructor(value: Value | null, arm: TypeId | null) {
        this.value = value;
        this.arm = arm;
    }
}

export const emptyCell = new Cell(null, null);

// Without the value. The arm stays, because another payload can be written to the same place.
export function emptied(cell: Cell): Cell { return new Cell(null, cell.arm); }

export function plainCell(value: Value): Cell { return new Cell(value, null); }
