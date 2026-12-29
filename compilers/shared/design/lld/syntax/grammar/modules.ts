/** [lld]
 * Data and work: Import and export lists, aliases, type markers and paths
 * Excludes: forwarding
 */

import { design } from "../../design.js";
import { ModuleAction } from "../tokens/declaration-roles.js";
import { type Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Scanner } from "../tokens/scan.js";
import type { SyntaxBuilder } from "../events/builder.js";

export function readModuleList(
    scanner: mut<Scanner>,
    builder: mut<SyntaxBuilder>,
    start: uint32,
    form: ModuleAction,
    reports: mut<Reports>,
): boolean {
    design();
}
