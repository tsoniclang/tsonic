import type { Definitions } from "@program/targets/definitions";
import type { Uint32Vector } from "@base/identity/uint32-vector";
/** [lld] The native parameters of a generic class. One struct stands for all its applications, so every question here is about the declaration. A field whose stored type the parameters cannot write adds one parameter. A mutable loan of a parameter needs no extra storage type if every application uses a pointer. Store a pointer to the class parameter with the field's own origin, which is distinct from any origins inside the argument. */
import type { Kind } from "@types/domains/domains";
import { design } from "../../design.js";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import { type TypeId } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";

/** [lld] Supply whole arms only when the source union lacks a recoverable parameter list in one or more applications. Index by source group to keep one binder order. */
export function payloadBinders(program: Program, source: Definitions): Uint32Vector {
    design();
}

/** [lld] One struct stands for all applications of a class. Its parameters are those of the class, and one more for each field whose type cannot be written with them, such as `T | null` where T can contain null. */
export class Generics {
    constructor(program: Program, layout: Layout) {
        design();
    }
    /** [lld] The record or union gets a struct without parameters, which a body with parameters cannot name. */
    close(this: mut<Generics>, type: TypeId): boolean {
        design();
    }

    /** [lld] Whether the type with the parameters of the declaration names the same native type for every application. Resolve union arguments from the shared pattern for fields, bindings, expressions and results alike. */
    written(program: Program, layout: Layout, declared: TypeId | null, type: TypeId): boolean {
        design();
    }

    /** [lld] The place of an argument among the native ones. Null for a type function, which Mojo cannot take. */
    index(program: Program, type: TypeId, position: uint32): uint32 | null {
        design();
    }

    count(program: Program, type: TypeId): uint32 {
        design();
    }

    extraCount(program: Program, type: TypeId): uint32 {
        design();
    }

    /** [lld] The field whose type is this extra parameter. */
    extraField(program: Program, type: TypeId, number: uint32): uint32 {
        design();
    }

    extra(program: Program, type: TypeId, field: uint32): uint32 | null {
        design();
    }

    /** [lld] Whether the class itself has an end: a hook, or a field with one that no argument decides. */
    ending(program: Program, type: TypeId): boolean {
        design();
    }

    reads(program: Program, type: TypeId): boolean {
        design();
    }

    changes(program: Program, type: TypeId): boolean {
        design();
    }

    copyable(program: Program, type: TypeId): boolean {
        design();
    }

    /** [lld] Whether the objects of the class own a value of this parameter. */
    holds(program: Program, type: TypeId, position: uint32): boolean {
        design();
    }
    /** [lld] Whether a value of the type owns what its argument at this place names. */
    stores(program: Program, type: TypeId, position: uint32): boolean {
        design();
    }

    /** [lld] Whether a value of the type owns a value whose type is a parameter. */
    owns(program: Program, type: TypeId): boolean {
        design();
    }
    /** [lld] The same for this one parameter. */
    ownsVariable(program: Program, type: TypeId, variable: TypeId | null): boolean {
        design();
    }
}

/** [lld] The forms that take the types inside them as parameters in Mojo as well. */
export function open(kind: Kind): boolean {
    design();
}
