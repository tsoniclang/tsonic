/** [lld]
 * Data and work: Top-level grammar and brace-aware recovery
 * Excludes: following imports
 */

import { design } from "../../design.js";
import { type Reports } from "../../diagnostics/reports.js";
import type { UnitSource } from "../../source/project.js";
import { type mut, type owned } from "../../platform/core.js";
import { ParsedFile } from "../events/file.js";

export function parseModule(unit: owned<UnitSource>, reports: mut<Reports>): ParsedFile | null {
    design();
}
