import type { OperationId } from "../../core/operations/operation.js";
import { chargeFlow } from "../../diagnostics/dimensions.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { stateOf } from "../obligations/holdings.js";
import type { Holdings, Records } from "../places/records.js";
import { dutyRelease } from "../state/evidence.js";
import { empty, includes, incomplete, possible, present, type StateId } from "../state/state.js";
import type { SubjectId, Subjects } from "../state/subjects.js";

// Reading a receiver for initialization needs storage on every path.
// Reading the receiver as a complete value additionally needs all fields.
export function readableOwner(state: StateId): boolean {
    return !includes(state, empty()) && !includes(state, possible());
}

// An occupied replacement, even one whose old end fails, retains rank.
// Only branches on which this part was vacant add a new acquisition.
export function acquiresRank(receiver: StateId, previous: StateId): boolean {
    return incomplete(receiver) && includes(previous, empty());
}

// A move removes all comparisons with the old acquisition. If that
// storage is subsequently refilled it follows every field still held.
export function vacate(subjects: mut<Subjects>, held: mut<Holdings>, subject: SubjectId): void {
    const object = subjects.object(subject);
    if (object.same(subject) || !incomplete(stateOf(subjects, held, object))) {
        return;
    }
    const count = subjects.fieldCount(object);
    for (let i: uint32 = 0; i < count; i += 1) {
        const other = subjects.field(object, i);
        if (subject.same(other)) {
            continue;
        }
        const earlier = subjects.knownArrival(subject, other);
        const later = subjects.knownArrival(other, subject);
        if (earlier !== null) {
            held.set(earlier, null);
        }
        if (later !== null) {
            held.set(later, null);
        }
    }
}

// The order belongs to these two arrivals in this construction. No
// permutation of the other fields is needed, including at a loop join.
export function acquire(
    records: mut<Records>,
    held: mut<Holdings>,
    subject: SubjectId,
    operation: OperationId,
    reports: mut<Reports>,
): boolean {
    const object = records.subjects.object(subject);
    if (object.same(subject)) {
        return true;
    }
    const receiver = stateOf(records.subjects, held, object);
    if (!acquiresRank(receiver, stateOf(records.subjects, held, subject))) {
        return true;
    }
    if (!records.subjects.lenient(subject).same(dutyRelease)) {
        return true;
    }
    const count = records.subjects.fieldCount(object);
    if (!reports.admitWork(chargeFlow, count, records.span(operation))) {
        return false;
    }
    for (let i: uint32 = 0; i < count; i += 1) {
        const other = records.subjects.field(object, i);
        if (other.same(subject) || !records.subjects.lenient(other).same(dutyRelease)) {
            continue;
        }
        if (!present(stateOf(records.subjects, held, other))) {
            continue;
        }
        const earlier = records.subjects.arrival(other, subject);
        held.set(earlier, possible());
    }
    return true;
}
