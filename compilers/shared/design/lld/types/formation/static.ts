/** [lld]
 * Data and work: Fits known integers into the required domain of a static input and retains open conversions
 * Excludes: ordinary conversion or overload selection
 * Fit a quoted literal in context. Require one Unicode scalar for char. Preserve exact text for
 * string including zero code units, escapes and supplementary characters. A typed argument keeps its
 * domain. Keep integral range checks, boolean identity and explicit conversions. Reject floats and
 * conversions from text to a number.
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Span } from "../../source/span.js";
import { type TypeId } from "../rows/type-rows.js";
import type { Types } from "./formation.js";

export function fit(
    types: mut<Types>,
    term: TypeId,
    domain: TypeId | null,
    site: Span,
    reports: mut<Reports>,
): TypeId | null {
    design();
}
