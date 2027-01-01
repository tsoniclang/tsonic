/** [lld] The native parameters of a generic class. One struct stands for all its applications, so every question here is about the declaration. A field whose stored type the parameters cannot write adds one parameter. */
import type { Kind } from "@types/domains/domains";
import { design } from "../../design.js";
import { Uint32Vector } from "@base/identity/uint32-vector";
import { type mut, type uint32 } from "@platform/core";
import type { Program } from "@program/rows/program";
import type { Definitions } from "@program/targets/definitions";
import { type TypeId } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";

/** [lld] The type of a field as its declaration or the open record writes it. */
export function openField(program: Program, source: Definitions, type: TypeId, position: uint32): TypeId | null {
    design();
}

/** [lld] Whether one struct stands for all applications of this class. */
export function genericClass(program: Program, type: TypeId): boolean {
    design();
}

/** [lld] One struct stands for all applications of a class. Its parameters are those of the class, and one more for each field whose type cannot be written with them, such as `T | null` where T can contain null. */
export class Generics {
    constructor(program: Program, layout: Layout, source: Definitions) {
        design();
    }
    /** [lld] The record gets a struct without parameters, which a body with parameters cannot name. */
    close(this: mut<Generics>, type: TypeId): boolean {
        design();
    }

    /** [lld] Whether the type with the parameters of the declaration names the same native type for every application. */
    written(
        program: Program,
        layout: Layout,
        declared: TypeId | null,
        type: TypeId,
        source: Definitions | null,
    ): boolean {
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
