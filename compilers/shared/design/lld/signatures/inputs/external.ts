/** [lld]
 * Derive the presence of a device implementation from the resolved binding. Never read a body label.
 * Data and work: Match operation offsets and validate modes, writes, retention and conditions
 * Keep the reader evidence unchanged for binding comparison. On an ordinary raw
 * operation with no caller evidence, form the residual call premise here.
 * An ordinary target description without a thread permits calls on the
 * program thread alone. Preserve the absence of reader evidence. Authored
 * declarations and special platform contracts still require a stated thread.
 * The same call premise applies to an ordinary authored external with no condition.
 * Record statedRequires only for an explicit operation requires fact, before
 * supplying a default premise or applying any special marker rule.
 * Admit accepts no for a local action with executor none only. Its no-failure proof is a demand on the closed suppliers at selection. Preserve ordinary callback refusals.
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
