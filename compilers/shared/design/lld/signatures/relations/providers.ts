/** [lld]
 * Owns: The native declaration that each source contract binds, and the comparison of the two
 * Excludes: Choosing the provider for a target
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { NativeSlots } from "../../types/formation/formation.js";
import type { Headers } from "../contracts/completed.js";

export function bindProviders(
    bindings: mut<Bindings>,
    headers: Headers,
    slots: NativeSlots | null,
    reports: mut<Reports>,
): boolean {
    design();
}
