import type { ConstantId } from "../core/constant.js";
import type { Field } from "../core/layout.js";
import type { Origin } from "../core/origin.js";
import type { ImplicitlyCopyable, uint32 } from "../platform/core.js";
import type { Span } from "../source/span.js";
import type { TypeId } from "../types/type-rows.js";

// What the owner of a value has to do at its end.
class Duty implements ImplicitlyCopyable {
    readonly label: string;

    constructor(label: string) { this.label = label; }
    same(other: Duty): boolean { return this.label === other.label; }
}

export type { Duty };

// The type is implicitly copyable.
export const dutyNothing = new Duty("nothing");
// The release only gives the storage back.
export const dutyPlain = new Duty("plain");
export const dutyRelease = new Duty("release");
// Somebody has to finish the value. It cannot be released.
export const dutyFinish = new Duty("finish");

// What a body does not say by itself. There is one object for each body.
export interface Evidence {
    span(origin: Origin): Span;
    // The name in the source at the root of the place that the origin names, and the name of the field at this depth
    // below the root. If there is none, the same as `span`.
    root(origin: Origin): Span;
    member(origin: Origin, depth: uint32): Span;
    // The whole declaration of the slot with this name.
    declaration(name: Origin): Span;
    // The value of a constant that is a test.
    truth(constant: ConstantId): boolean;
    // Whether this is the body of a `@finish` method.
    terminal(): boolean;
    duty(type: TypeId): Duty;
    // The fields of a class. Other types have none.
    fieldCount(type: TypeId): uint32;
    field(type: TypeId, position: uint32): Field;
}
