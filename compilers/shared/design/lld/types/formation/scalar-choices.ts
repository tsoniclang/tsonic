/** [lld]
 * Owns: projecting an already proved finite choice for scalar operations.
 * Use the surviving equality alternatives of conditions(subject), after filters.
 * Return no scalar view if one alternative is undecided or non-scalar. Preserve
 * the existing scalar iteration order for literal fit, conversions and operations.
 * Excludes: recognizing bounds by syntax, admission and overload selection.
 * Do not enumerate the members of a BaseSet on its subject. Enumerate
 * them on an explicit BaseProjection, using the proof for its subject
 * in this scope. Keep the identity of the projection as the varying
 * column. Ordinary equality choices still use their original subject.
 */

import { design } from "../../design.js";
import type { TypeId } from "../rows/type-rows.js";
import type { Types } from "./formation.js";
import type { Subject } from "./bounds.js";
import type { ScalarSet } from "../builtins/open-numbers.js";

/** [lld] Use the scalar domain of the written base before forming a refinement. */
export function scalarBase(types: Types, type: TypeId): boolean {
    design();
}

/** [lld] The declared scalar representations of this term, ignoring nominal identity. */
export function scalarBases(types: Types, subject: Subject): ScalarSet | null {
    design();
}

export function scalarChoices(types: Types, subject: Subject): ScalarSet | null {
    design();
}

// [lld] Require every possible member to be numeric. For an open operation
// [lld] exclude an already concrete numeric type.
export function numericChoices(types: Types, subject: Subject, open: boolean): ScalarSet | null {
    design();
}
