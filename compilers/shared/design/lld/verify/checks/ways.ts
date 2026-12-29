/** [lld]
 * Owns: How control can leave each operation of a template for some type
 * Excludes: Which type an instance has
 */

import { design } from "../../design.js";
import { Outcome, type Verified } from "../../core/bodies/verified.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Ways } from "../../core/bodies/ways.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Course } from "../effects/course.js";

export function waysOf(course: Course, reports: mut<Reports>): Ways | null {
    design();
}

export function includesWay(
    template: Ways,
    id: OperationId,
    outcome: Outcome,
    endFails: boolean,
    exit: uint32,
): boolean {
    design();
}

export function checkWays(template: Ways, closed: Verified): boolean {
    design();
}
