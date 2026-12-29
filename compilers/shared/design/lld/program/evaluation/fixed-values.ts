/** [lld]
 * Owns: whether two computed constants are the same
 * Excludes: computing them
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Headers } from "../../signatures/contracts/completed.js";
import type { ProgramRows } from "../rows/program.js";
import type { Values } from "./values.js";

export function compareValues(
    bindings: Bindings,
    headers: Headers,
    rows: ProgramRows,
    values: Values,
    reports: mut<Reports>,
): boolean {
    design();
}
