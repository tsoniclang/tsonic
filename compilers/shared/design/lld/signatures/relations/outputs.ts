/** [lld]
 * Owns: checking that a subject and all non-output arguments determine one tuple.
 * Group claims by interface and normalized subject. Substitute declaration actuals,
 * self, defaults and outer entries before checking each potentially overlapping key.
 * Compare the two answers under the equalities required by that overlap. Temporary
 * unification may disprove overlap, never assign a caller's variables. Require the
 * tuple to agree in every remaining case. Include re-exports and right-hand slots.
 * Equal outputs do not choose between two applicable suppliers. Reject a conflict
 * at the later claim, citing both, even if the owner is never instantiated.
 * Apply the same key and output comparison to unconditional claims made together
 * on a formal, including nested entries. A written conjunction must also give
 * one exact type to each field name. Report BIND01 at the later incompatible
 * requirement and relate the earlier site. Alternatives are independent.
 * Excludes: variance, method selection or storing another copy of the claims
 */

import { design } from "../../design.js";
import type { DeclarationId } from "../../names/declarations/declaration.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { Headers } from "../contracts/completed.js";

export function output(bindings: Bindings, owner: DeclarationId, position: uint32): boolean {
    design();
}

export function coherent(
    bindings: Bindings,
    headers: mut<Headers>,
    owner: DeclarationId,
    reports: mut<Reports>,
): boolean {
    design();
}
