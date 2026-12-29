/** [lld]
 * Owns: Reading and changing the state of a subject and its parts, and the first hole
 * Excludes: Findings
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { Holdings } from "../places/records.js";
import { type Duty } from "../state/evidence.js";
import { type StateId } from "../state/state.js";
import { type SubjectId, type Subjects } from "../state/subjects.js";

export function usual(subjects: Subjects, subject: SubjectId): StateId {
    design();
}

export function mergedHolding(
    subjects: Subjects,
    key: SubjectId,
    left: StateId | null,
    right: StateId | null,
): StateId | null {
    design();
}

export function stateOf(subjects: Subjects, held: Holdings, subject: SubjectId): StateId {
    design();
}

export function setState(subjects: Subjects, held: mut<Holdings>, subject: SubjectId, state: StateId): void {
    design();
}

export function needOf(subjects: Subjects, held: Holdings, subject: SubjectId): Duty {
    design();
}

export function settle(subjects: Subjects, held: mut<Holdings>, subject: SubjectId): void {
    design();
}

export function hole(subjects: Subjects, held: Holdings, subject: SubjectId): SubjectId | null {
    design();
}

export function arrived(subjects: Subjects, held: Holdings, first: SubjectId, second: SubjectId): SubjectId | null {
    design();
}
