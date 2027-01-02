/** [lld]
 * Require the ordinary trait on a nested nominal field. Associate a marker only with a parameter delegating to a foreign leaf.
 * Use a projected witness only for the specific operation called by this consuming end. Test the child layout or position for that same operation.
 * Instantiate each nested predicate in the scope of the consuming implementation. A fixed position contributes its actual type, even deep inside the predicate. Preserve the existing class read parameters and bounds without introducing a new slot.
 * The implementation that releases a class retains the bounds on the constructor parameters of its stored associated types.
 * Owns: Applied arguments, predicates and native marker projections on explicit ends.
 * Omit fixed parameters from binders. Preserve their types on the receiver. Use the same declaration slots as the method.
 * Keep the release bound selected by the hook. Resolve the marker through the existing subject without adding a binder.
 * Excludes: Selecting ends, storage, the cleanup body and its ordering.
 */
import { design } from "../../../design.js";
import type { TypeEnd } from "../../tree/item.js";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import type { Run } from "../../tree/run.js";
import type { Type } from "../../tree/type.js";
import type { Forms } from "./typing.js";

/** [lld] Retain fixed arguments as typed Rust values in the implementation target. Leave the target absent for a fully general declaration. */
export function releaseArguments(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    design();
}

/** [lld] Require the exact consuming operation of an owned field with open arguments. Within the same ownership component keep direct parameter bounds to avoid a circular proof. */
export function applyEnd(tree: mut<Tree>, forms: Forms, owner: TypeId, end: mut<TypeEnd>): void {
    design();
}

/** [lld] Bind only the original parameters used by the explicit end. */
export function releaseParameters(tree: mut<Tree>, forms: Forms, owner: TypeId): Run<Type> | null {
    design();
}
