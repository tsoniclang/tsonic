/** [lld]
 * Data and work: Match operation offsets and validate modes, writes, retention and conditions
 * Excludes: loading providers
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import { ExternalRules } from "../../source/external.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type ExternalHead } from "./bounded.js";
import type { Types } from "../../types/formation/formation.js";

export function contractOf(
    bindings: Bindings,
    head: ExternalHead,
    types: Types,
    reports: mut<Reports>,
): ExternalRules | null {
    design();
}
