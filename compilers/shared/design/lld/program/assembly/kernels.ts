/** [lld]
 * Owns: preparation after verification and before publication
 * Leaves to others: parsing or lowering a second body
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { Kernels } from "../rows/kernels.js";
import type { Program } from "../rows/program.js";

export function prepareKernels(program: Program, bindings: Bindings, reports: mut<Reports>): Kernels | null {
    design();
}
