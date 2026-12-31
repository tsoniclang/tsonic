/** [lld]
 * Owns: After a refused stage, the types of the bodies that were not checked yet and mention only intact declarations
 * Build the dependency graph for recovery only when a body remains to check.
 * Admit the complete dependency scan before checking the first such body.
 * A retained source finding already accounts for that declaration.
 * Excludes: Ownership, instances and publication
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import type { mut } from "../../platform/core.js";
import type { HeaderTasks } from "../../signatures/headers/headers.js";
import type { Sources } from "./sources.js";

export function checkRefused(
    bindings: Bindings,
    tasks: mut<HeaderTasks>,
    sources: Sources,
    reports: mut<Reports>,
): void {
    design();
}
