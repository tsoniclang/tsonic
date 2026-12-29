/** [lld]
 * Owns: the subject of consecutive directives and the checked markers
 * Leaves to others: evaluation of module constants
 */

import { design } from "../../design.js";
import type { Reports } from "../../diagnostics/reports.js";
import type { Bindings } from "../../names/resolution/scopes.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Request } from "./requests.js";
import { Attributes } from "../rows/attributes.js";
import type { ProgramRows } from "../rows/program.js";

export function checkedAttributes(
    bindings: Bindings,
    rows: ProgramRows,
    requests: List<Request>,
    reports: mut<Reports>,
): Attributes | null {
    design();
}
