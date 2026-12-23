import { type TypeId, type PassingMode } from "../types/type-rows.js";
import type { Id } from "../base/id.js";
import type { InstanceId } from "./key.js";
import type { Origin } from "./origin.js";
import type { Run } from "./run.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";

export class Field implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly name: string;
    readonly type: TypeId;
    readonly content: PassingMode;
    // It is declared `readonly`.
    readonly frozen: boolean;

    constructor(origin: Origin, name: string, type: TypeId, content: PassingMode, frozen: boolean) {
        this.origin = origin;
        this.name = name;
        this.type = type;
        this.content = content;
        this.frozen = frozen;
    }
}

// A closed class. A `FieldStep` is a position in `fields`.
export class ClassLayout implements ImplicitlyCopyable {
    readonly origin: Origin;
    readonly type: TypeId;
    readonly name: string;
    readonly reference: boolean;
    readonly fields: Run<Field>;

    constructor(origin: Origin, type: TypeId, name: string, reference: boolean, fields: Run<Field>) {
        this.origin = origin;
        this.type = type;
        this.name = name;
        this.reference = reference;
        this.fields = fields;
    }
}

export class FieldPart implements ImplicitlyCopyable {
    readonly position: uint32;
    readonly type: TypeId;

    constructor(position: uint32, type: TypeId) {
        this.position = position;
        this.type = type;
    }
}

// Only the active arm is released.
export class ArmPart implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

// All elements of an array, the last one first.
export class ElementsPart implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

// The value inside a `Shared` or a `Mutex`.
export class PayloadPart implements ImplicitlyCopyable {
    readonly type: TypeId;

    constructor(type: TypeId) { this.type = type; }
}

export type CleanupPart = FieldPart | ArmPart | ElementsPart | PayloadPart;

// How a value of this type is released: first the hook on the whole value, then the parts in this order.
// A type whose release is plain has no row. A resource without parts still has one.
export class Cleanup implements ImplicitlyCopyable {
    readonly type: TypeId;
    readonly hook: InstanceId | null;
    readonly parts: Run<CleanupPart>;

    constructor(type: TypeId, hook: InstanceId | null, parts: Run<CleanupPart>) {
        this.type = type;
        this.hook = hook;
        this.parts = parts;
    }
}

export type ClassLayoutId = Id<ClassLayout>;
export type CleanupId = Id<Cleanup>;
