/** [lld]
 * Data and work: Fits known integers into the required domain of a static input and retains open conversions
 * Excludes: ordinary conversion or overload selection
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
