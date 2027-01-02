/** [lld]
 * Preserve the address of a borrowed record field, including a whole tagged union. A pattern on the referent must dereference this address exactly once.
 * A scalar projected from an open borrowed field reads its loan place. Preserve the typed address for every other field.
 * Dereference a scalar field once when the read parameter of a record stores it by address.
 * Owns: The stored form of a native field and its conversion to and from the source type.
 * Use the closed field storage choice. Only layout reads descriptor spelling. Reject an unknown choice before emission.
 * Excludes: Finding the place or its evaluation order.
 */

import { design } from "../../../design.js";
import { type mut, type uint32 } from "@platform/core";
import type { Id } from "@base/identity/id";
import type { TypeId } from "@types/rows/type-rows";
import { type Expression } from "../../tree/expression.js";
import type { Tree } from "../../tree/tree.js";
import type { Forms } from "../types/typing.js";

/** [lld] Name one field of an evaluated object. A native field keeps the form of its storage. */
export function fieldPlace(
    tree: mut<Tree>,
    forms: Forms,
    object: Id<Expression>,
    type: TypeId,
    position: uint32,
): Id<Expression> {
    design();
}

/** [lld] Whether a read or a write of the place needs a conversion. */
export function converts(tree: Tree, place: Id<Expression>): boolean {
    design();
}

/** [lld] Convert the stored value to the source type. */
export function readStored(tree: mut<Tree>, place: Id<Expression>): Id<Expression> {
    design();
}

/** [lld] Convert the value to the stored type before the write. */
export function writeStored(tree: mut<Tree>, place: Id<Expression>, value: Id<Expression>): Id<Expression> {
    design();
}
