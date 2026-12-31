/** [lld]
 * Owns: admissible forms, access and required features at a use
 * Leaves to others: the capabilities of the installed hardware
 * A device cannot manufacture a checked host value. Apply the incoming
 * value rule to device results and writes. A refinement supplies no
 * Plain storage permission, including inside a transferred aggregate.
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Program } from "../rows/program.js";

export function checkDevices(program: mut<Program>, bindings: Bindings, reports: mut<Reports>): boolean {
    design();
}
