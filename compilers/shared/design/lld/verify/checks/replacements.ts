/** [lld]
 * Owns: Vacate and acquire places and maintain field arrival order across replacement
 * Excludes: Choosing cleanup destinations
 */

import { design } from "../../design.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut } from "../../platform/core.js";
import type { Holdings, Records } from "../places/records.js";
import { type StateId } from "../state/state.js";
import type { SubjectId, Subjects } from "../state/subjects.js";

export function readableOwner(state: StateId): boolean {
    design();
}

export function acquiresRank(receiver: StateId, previous: StateId): boolean {
    design();
}

export function vacate(subjects: mut<Subjects>, held: mut<Holdings>, subject: SubjectId): void {
    design();
}

export function acquire(
    records: mut<Records>,
    held: mut<Holdings>,
    subject: SubjectId,
    operation: OperationId,
    reports: mut<Reports>,
): boolean {
    design();
}
