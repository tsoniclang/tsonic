/** [lld]
 * Owns: The Send and Sync implementations that a class promises for itself.
 * Retain the applied native arguments of each exact class that has the capability. Never extend a promise to unchecked applications.
 * Excludes: Deciding whether the promise is allowed. The checked class layout states it.
 */

import { design } from "../../../design.js";
import type { TypeId } from "@types/rows/type-rows";
import type { mut, uint32 } from "@platform/core";
import type { Tree } from "../../tree/tree.js";
import { type Forms } from "./typing.js";

/** [lld] Queue one implementation for each promised capability, with a bound for every field type that must hold it. Return false while the layout of a needed type is still open. */
export function threadPromises(tree: mut<Tree>, forms: Forms, type: TypeId, lifetimes: uint32): boolean {
    design();
}
