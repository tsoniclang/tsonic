/** [lld]
 * Data and work: Match operation offsets and validate modes, writes, retention and conditions
 * Keep the reader evidence unchanged for binding comparison. On an ordinary raw
 * operation with no caller evidence, form the residual call premise here.
 * For a directly imported native file only, an unstated calling thread
 * restricts the call to the program thread. Preserve the caller premise.
 * Package imports, authored bindings and special roles still require
 * their own evidence. An input-relative thread remains unsupported.
 * The same call premise applies to an ordinary authored external with no condition.
 * Record statedRequires only for an explicit operation requires fact, before
 * supplying a default premise or applying any special marker rule.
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
