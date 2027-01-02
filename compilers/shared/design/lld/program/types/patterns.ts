/** [lld]
 * Connect each checked open source, its invertible images and the checked
 * template of its unambiguous alias. Choose a pattern that projects every
 * member of that component, including its open sources. Prefer a declared
 * template among equally general patterns, then declaration order. The
 * number or order of checked applications never chooses a pattern.
 * If no one record covers the component, use its prepared anonymous layout.
 * A fixed field has the same closed type in every contributing declaration.
 * Two other fields share a formal exactly when they agree in every declaration.
 * Order these formals by the first field in canonical name order. Field names
 * and access must already agree. Project the whole field, including a list or
 * another record. Check every selected edge against the resulting pattern.
 * Use one order of independent formals for the whole family. The same
 * argument can fill several independent positions in another source.
 * Include an existing non-null union if both sides have that projection.
 * Prefer the exact member even if another member has the same nominal head.
 * Reserve fixed alternatives before matching unique nominal declarations.
 * Match a sole remaining pair by elimination. Check all pairs against
 * the same substitution. Never pair arms by ordinal.
 * Keep an ambiguous, missing, flattened or collapsed correspondence separate.
 */
import { design } from "../../design.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { IdList } from "../../base/identity/list.js";
import type { Types } from "../../types/formation/formation.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { borrow, mut } from "../../platform/core.js";
import type { List } from "../../platform/list.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { ProgramRows } from "../rows/program.js";

/** [lld]
 * Before the type table closes, prepare layouts only for overlapping records
 * with no covering declaration. Use private unnamed variables outside the
 * declared parameter positions. Preserve access and every fixed field.
 * Do not introduce a declaration, an alias, a constraint or an application.
 * Map each participating open source to its anonymous layout.
 */
export function recordPatterns(types: mut<Types>, rows: ProgramRows): PairIndex {
    design();
}

/** [lld] Relate open terms to their checked images in the scope chosen by the caller. */
export class Images {
    private readonly types: borrow<Types, types>;
    private pairs: PairIndex;
    constructor(types: Types) {
        design();
    }
    /** [lld] Include nested correspondences only where the structural projections agree. */
    add(this: mut<Images>, source: TypeId | null, closed: TypeId): void {
        design();
    }
    /** [lld] Include the result, slots and expressions of the body with their written types. */
    body(this: mut<Images>, body: Body): void {
        design();
    }
    /** [lld] Open records in each component with no covering declaration. */
    overlaps(): List<IdList<TypeRow>> {
        design();
    }
    /** [lld] Map each participating source and image to the covering pattern plus one. */
    origins(prepared: PairIndex): Uint32Vector {
        design();
    }
}
