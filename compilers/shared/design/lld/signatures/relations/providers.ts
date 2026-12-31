/** [lld]
 * Owns: The native declaration that each source contract binds, and the comparison of the two
 * Resolve a callable group by the complete native formal count, including
 * explicit receivers, selected location keys and a trailing executor when required.
 * Excludes: Choosing the provider for a target
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Headers } from "../contracts/completed.js";

/** [lld]
 * A reference to an absent static native member reports EXTERNAL02 at
 * the reference. Identify the requested receiver and member and keep
 * the declaration as a related location. Do not select another form.
 */
export function bindProviders(bindings: mut<Bindings>, headers: mut<Headers>, reports: mut<Reports>): boolean {
    design();
}
