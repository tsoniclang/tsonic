/** [lld]
 * Data and work: Rename binder domains, detect duplicates and validate operator slots
 * Excludes: ranking candidates
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type Reports } from "../../diagnostics/reports.js";
import { Types } from "../../types/formation/formation.js";
import { SignatureFormation } from "../types/annotations.js";

export function checkOverloads(
    bindings: Bindings,
    types: mut<Types>,
    formation: mut<SignatureFormation>,
    reports: mut<Reports>,
): boolean {
    design();
}
