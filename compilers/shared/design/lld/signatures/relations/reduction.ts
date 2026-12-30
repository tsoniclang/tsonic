/** [lld]
 * Owns: choosing the first applicable equation of a normalized application.
 * Read Equations in order. Build Question with substituted subject and predicate,
 * then call prove. Use the bindings of Proven to substitute only the chosen result.
 * Impossible advances to the next row. Undecided retains the canonical application
 * and the dependency. Invalid forwards the finding. Never use a later definite row
 * in place of an earlier undecided one. On resumption normalize all changed inputs.
 * Use a work list keyed by head, ordered actuals and visible proof environment.
 * Cache proven reductions separately from source sites. Report repeated active keys
 * with the selected chain, charge growth and stop at the compiler work limit.
 * Normalize children through the same reconstruction as substitution. Never
 * enter a constructor template until it has its arguments. Check restrictions
 * under the captured tuple before entering the chosen arm. Discard tentative
 * obligations on a failed row. No active or unresolved answer escapes its scope.
 * Excludes: parsing a pattern, interpreting scalar code or a second test of a claim
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { mut } from "../../platform/core.js";
import type { Span } from "../../source/span.js";
import type { Subject } from "../../types/formation/bounds.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Headers } from "../contracts/completed.js";

// [lld] Before a use, require a determining position for each capture in
// [lld] every alternative. Follow only injective positions, public fields
// [lld] and determined claim outputs. A stored union can determine one
// [lld] residual when every fixed arm is excluded by its restrictions.
// [lld] Check exclusions through the normal proof entry without committing
// [lld] trial obligations. Report KIND01 at the first undetermined capture.
export function checkCaptures(bindings: Bindings, headers: mut<Headers>, reports: mut<Reports>): boolean {
    design();
}

// [lld] Return the reduced type or the retained open application. Null has a finding.
export function reduce(
    bindings: Bindings,
    headers: mut<Headers>,
    application: Subject,
    site: Span,
    reports: mut<Reports>,
): TypeId | null {
    design();
}
