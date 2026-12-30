/** [lld]
 * Owns: How many lifetimes the struct of a type names, and which of them each field has.
 * Excludes: The lifetimes of a signature, see origins. Whether a type holds a loan at all, see Layout.lifetime.
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Layout } from "./layout.js";

/** [lld] The names of one field, counted from 1 in the struct. The two are equal unless the field is a loan for change with loans
 * inside. 0 for a field without a loan. */
export class FieldLifetimes implements ImplicitlyCopyable {
    readonly address: uint32;
    readonly content: uint32;

    constructor(address: uint32, content: uint32) {
        design();
    }
}

/** [lld] The type whose struct names the lifetimes: the payload of an optional, otherwise the type itself. */
export function aggregate(layout: Layout, type: TypeId): TypeId {
    design();
}

/** [lld] Walk the fields in order up to this one. Only for a type with more than one lifetime. */
export function fieldLifetimes(layout: Layout, type: TypeId, position: uint32): FieldLifetimes {
    design();
}

/** [lld] Called once for each type that holds a loan, while the layout is made. One for a native type, a packed class, a type without
 * fields and a type that contains itself. Otherwise the sum over the fields, and at least one. */
export function countLifetimes(layout: Layout, type: TypeId): uint32 {
    design();
}
