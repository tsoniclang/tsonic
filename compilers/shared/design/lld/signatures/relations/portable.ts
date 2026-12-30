/** [lld]
 * Owns: Check every common export for a portable signature
 * Follow domains, hidden entries, defaults, promises and each stated predicate.
 * A selected computation contributes its target, receiver, specialization
 * and operands even if its result has a portable primitive type.
 * Excludes: Choosing replacements
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Headers } from "../contracts/completed.js";

export function checkPublicForms(bindings: Bindings, headers: Headers, reports: mut<Reports>): boolean {
    design();
}
