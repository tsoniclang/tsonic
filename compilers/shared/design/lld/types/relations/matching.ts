/** [lld]
 * Owns: matching normalized type structure and proving stable apartness.
 * Equal terms match first. Use only injective projections, compare repeated
 * captures after substitution and ignore wildcards. Treat unknown constructor
 * applications, non-injective aliases, calculations and collapsing unions as
 * opaque. For apartness abstract identical opaque terms together before an
 * occurs check. Failed temporary unification proves a mismatch. A possible
 * unifier cannot fill an input. Keep a blocked dependency for the proof owner.
 * For a stored union remove known members once, check a single residual capture
 * against its disjointness constraint and rebuild the exact normalized union.
 * Empty means never if admitted. Reject ambiguous capture positions before use.
 * Charge each pair on the ordinary work list. Do not distribute or search subsets.
 * Excludes: consulting claims, choosing a conditional branch or binding free inputs
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { ImplicitlyCopyable, mut } from "../../platform/core.js";
import type { Types } from "../formation/formation.js";
import type { Span } from "../../source/span.js";
import type { TypeId, TypeRange } from "../rows/type-rows.js";

export class Pattern implements ImplicitlyCopyable {
    readonly subject: TypeId;
    readonly expected: TypeId;
    readonly captures: TypeRange;

    constructor(subject: TypeId, expected: TypeId, captures: TypeRange) {
        design();
    }
}

export class Apart implements ImplicitlyCopyable {}

export class Blocked implements ImplicitlyCopyable {
    readonly term: TypeId;

    constructor(term: TypeId) {
        design();
    }
}

// [lld] An empty range is a successful ground match. Null has a finding.
export function match(
    types: mut<Types>,
    pattern: Pattern,
    site: Span,
    reports: mut<Reports>,
): TypeRange | Apart | Blocked | null {
    design();
}

// [lld] An ordered key and its associated answers from one claim. The
// signature layer alone selects key and output positions.
export class Mapping implements ImplicitlyCopyable {
    readonly inputs: TypeRange;
    readonly outputs: TypeRange;

    constructor(inputs: TypeRange, outputs: TypeRange) {
        design();
    }
}

// [lld] Unify corresponding keys in one private trial. Disjoint keys agree
// vacuously. Otherwise their answers must already be equal under exactly
// those equations. Never bind an additional variable for an answer.
export function consistent(
    types: mut<Types>,
    left: Mapping,
    right: Mapping,
    site: Span,
    reports: mut<Reports>,
): boolean | null {
    design();
}
