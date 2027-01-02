/** [lld]
 * Structural projection of a checked record or union. Observe only the
 * source and image. Respect repeated variables, field access, nominal
 * owners, callable conventions and unique union arm correspondence.
 */
import { design } from "../../design.js";
import type { PairIndex } from "../../base/identity/pair-index.js";
import type { IdList } from "../../base/identity/list.js";
import type { Types } from "../../types/formation/formation.js";
import type { AliasUse, TypeId, TypeRow } from "../../types/rows/type-rows.js";
import type { mut } from "../../platform/core.js";

/** [lld]
 * Compare two complete unions of the same cardinality. Reserve exact arms
 * before pairing nominal heads unique among the unclaimed arms on both
 * sides. At most one remaining pair follows by elimination. Check every
 * pair against the same variable bindings. Return the image arms in
 * pattern order only after proving the entire correspondence.
 */
export function arms(types: Types, pattern: TypeId, image: TypeId, matches: mut<PairIndex>): IdList<TypeRow> | null {
    design();
}

/** [lld] Look up one member through the complete checked correspondence, in either direction. */
export function arm(types: Types, to: TypeId, from: TypeId, member: TypeId): TypeId | null {
    design();
}

/** [lld]
 * The use of an alias that names a generic union or record. Only an application that AliasUses
 * keeps without a conflict supplies a name. Otherwise the type keeps its open form without the
 * name of an author.
 */
export function declared(types: Types, source: TypeId): AliasUse | null {
    design();
}

/** [lld] Match one image to the pattern. A variable always projects to a single term. */
export function argumentsOf(types: Types, pattern: TypeId, image: TypeId, matches: mut<PairIndex>): boolean {
    design();
}

/** [lld] Order used formals by declaration and position. Omit variables outside the pattern. */
export function variables(types: Types, source: TypeId): IdList<TypeRow> {
    design();
}
