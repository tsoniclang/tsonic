/** [lld]
 * Owns: How many lifetimes the struct of a type names, and which of them each field has.
 * Excludes: The lifetimes of a signature, see origins. Whether a type holds a loan at all, see Layout.lifetime.
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";
import type { Program } from "@program/rows/program";

/** [lld] The names of one field, counted from 1 in the struct. */
export class FieldLifetimes implements ImplicitlyCopyable {
    /** [lld] 0 if the field is no loan. */
    readonly address: uint32;
    /** [lld] The first name of the content and how many it has. In a loan for reading of a union or a slice it is the name of the address. */
    readonly first: uint32;
    readonly count: uint32;

    constructor(address: uint32, first: uint32, count: uint32) {
        design();
    }
}

/** [lld] The type whose struct names the lifetimes: the payload of an optional, otherwise the type itself. */
export function aggregate(program: Program, type: TypeId): TypeId {
    design();
}

/** [lld] How many lifetimes stand inside of a value of this type. 0 without a loan. */
export function insideCount(program: Program, layout: Layout, type: TypeId): uint32 {
    design();
}

/** [lld] Walk the fields in order up to this one. */
export function fieldLifetimes(program: Program, layout: Layout, type: TypeId, position: uint32): FieldLifetimes {
    design();
}

/** [lld] Whether the struct of a type takes over names. False for a native type, a packed class, a type without fields and a type that
 * contains itself, which have one name. */
export function namesFields(program: Program, layout: Layout, type: TypeId): boolean {
    design();
}
