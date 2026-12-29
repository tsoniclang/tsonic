/** [lld]
 * Owns: First stores to direct readonly fields and loan fields across branches and loops
 * Excludes: Values of other fields, conflicts
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import { type StatementId } from "../rows/statements.js";

/** [lld]
 * Start all switch paths from the one subject. Carry installation facts on
 * unmatched paths to the following test. Join matches at their shared body
 * and join only actual fallthroughs at exit, including a possible miss.
 */
export function installations(
    context: Context,
    rows: mut<TypedRows>,
    root: StatementId,
    reports: mut<Reports>,
): boolean {
    design();
}
