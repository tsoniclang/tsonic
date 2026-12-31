/** [lld]
 * Use the retained type of a selected field, result, binding or expression to witness
 * the open form of a closed union. Descend matching lists and nominal applications.
 * Count a source and closed type pair once. Prefer the witnessed source with the
 * most distinct images and break ties by source position. A family must share a
 * single actual source, never just a sequence of pairwise similarities.
 * Include an existing non-null union if both sides have that projection.
 * Prefer the exact member even if another member has the same nominal head.
 * Match varying nominal arms by unique declaration and an
 * optional payload by the complement of absence. Never pair arms by ordinal.
 * Keep an ambiguous, missing, flattened or collapsed correspondence separate.
 */
import { design } from "../../design.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Program } from "../rows/program.js";
import type { Selection } from "./control/select.js";
import type { Types } from "../../types/formation/formation.js";
import type { TypeId } from "../../types/rows/type-rows.js";

export function arm(types: Types, union: TypeId, source: TypeId): TypeId | null {
    design();
}
export function unions(program: Program, selected: Selection): Uint32Vector {
    design();
}
