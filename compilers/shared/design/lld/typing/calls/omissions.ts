/** [lld]
 * Owns: whether a call could mean something that was left out
 * Excludes: the choice of an overload
 */

import { design } from "../../design.js";
import { Finding } from "../../diagnostics/finding.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { TypedRows } from "../rows/body.js";
import type { Context } from "../context/context.js";
import type { LeftOut } from "../inference/overloads.js";
import type { Solution } from "./solutions.js";

export function omitted(
    context: mut<Context>,
    rows: TypedRows,
    inputs: Solution,
    missing: LeftOut,
    reports: mut<Reports>,
): Finding | null {
    design();
}
