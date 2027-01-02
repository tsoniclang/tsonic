/** [lld]
 * Owns: The errors that leave one body, and the bodies that it names
 * Always use the ownership walk when a joined body carries release obligations.
 * A bare type query cannot see a failure contributed by another application.
 * Excludes: Order of the bodies
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import type { BodyId } from "../../core/storage/key.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { Course } from "../effects/course.js";
import type { Escaped, Summaries } from "../effects/effects.js";
import { type Evidence } from "../state/evidence.js";
import type { Records } from "../places/records.js";

/** [lld] Collect direct failures without retaining a graph of predecessors. */
export function scan(course: Course, reports: mut<Reports>): Escaped | null {
    design();
}

export function link(summaries: mut<Summaries>, id: BodyId, body: Body, evidence: Evidence): void {
    design();
}

export function requestComparisons(course: Course, records: mut<Records>): void {
    design();
}

export function checkComparisons(course: Course, records: Records): void {
    design();
}
