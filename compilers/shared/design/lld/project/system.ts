/** [lld]
 * Owns: select the checked source query and active conditional uses before native descriptions
 * Excludes: reading the host OS or describing a native member
 */

import { design } from "../design.js";
import type { Reports } from "../diagnostics/reports.js";
import type { Discovery } from "../names/modules/discovery.js";
import { type mut } from "../platform/core.js";
import type { Admitted } from "./input.js";

export function selectSystem(
    discovery: mut<Discovery>,
    admitted: Admitted,
    linux: boolean,
    reports: mut<Reports>,
): void {
    design();
}
