/** [lld]
 * Owns: value and control dependencies of barriers through calls and loops
 * Leaves to others: runtime synchronization
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { Visits } from "./storage.js";

export function uniform(visits: Visits, reports: mut<Reports>): boolean {
    design();
}
