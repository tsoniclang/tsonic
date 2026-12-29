/** [lld]
 * Data and work: Classes and interfaces that need themselves with a larger type argument each time
 * Excludes: functions, whose instances have a limit of their own
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import type { Headers } from "../contracts/completed.js";

export function endingTypes(bindings: Bindings, headers: Headers, reports: mut<Reports>): boolean | null {
    design();
}
