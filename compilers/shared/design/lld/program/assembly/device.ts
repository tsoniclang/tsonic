/** [lld]
 * Owns: admissible forms, access and required features at a use
 * Leaves to others: the capabilities of the installed hardware
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Program } from "../rows/program.js";

export function checkDevices(program: mut<Program>, bindings: Bindings, reports: mut<Reports>): boolean {
    design();
}
