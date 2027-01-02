/** [lld] Use a local family trait per arity for applications of a native nominal
 * constructor parameter. Its associated type Of binds the remaining arguments.
 * Resolve the constructor in its declaring owner independently of release specialization.
 * The constructor witness carries its fixed arguments in template order.
 * Define Of by the class declaration with each bound entry replaced by its
 * corresponding parameter, and each other position by a capture. Reuse this
 * implementation in every application of the same nominal head and holes.
 * A constructor used solely for identity needs only its type marker.
 */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { Tree } from "../../tree/tree.js";
import type { Forms } from "./typing.js";

export function familyBound(forms: Forms, actual: TypeId, prior: string | null): string | null {
    design();
}

export function familyTraits(tree: mut<Tree>, forms: Forms): void {
    design();
}
