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
 * A nominal arm is found by its declaration. In X | null the one other arm is found by the absence arm if one of the two
 * is a variable or both have the same kind, such as { value: T } | null and T[] | null. The caller compares the contents.
 */
export function arm(types: Types, union: TypeId, source: TypeId): TypeId | null {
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
