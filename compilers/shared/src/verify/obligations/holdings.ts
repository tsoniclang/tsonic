import { IdList } from "../../base/identity/list.js";
import { is, type mut, type uint32 } from "../../platform/core.js";
import type { Holdings } from "../places/records.js";
import { type Duty, dutyNothing } from "../state/evidence.js";
import { empty, full, joined, lenient, settled, type StateId, whole } from "../state/state.js";
import { ArrivalSubject, FieldSubject, type Subject, type SubjectId, type Subjects } from "../state/subjects.js";

// Without a row a slot is empty and a field is full. A row never says the same.
export function usual(subjects: Subjects, subject: SubjectId): StateId {
    return is<FieldSubject>(subjects.at(subject)) ? full() : empty();
}

export function mergedHolding(
    subjects: Subjects,
    key: SubjectId,
    left: StateId | null,
    right: StateId | null,
): StateId | null {
    if (is<ArrivalSubject>(subjects.at(key))) {
        return left === null ? right : left;
    }
    const normal = usual(subjects, key);
    const state = joined(left === null ? normal : left, right === null ? normal : right);
    return state.same(normal) ? null : state;
}

export function stateOf(subjects: Subjects, held: Holdings, subject: SubjectId): StateId {
    const row = held.get(subject);
    return row === null ? usual(subjects, subject) : row;
}

export function setState(subjects: Subjects, held: mut<Holdings>, subject: SubjectId, state: StateId): void {
    held.set(subject, state.same(usual(subjects, subject)) ? null : state);
}

// What the value there can need now.
export function needOf(subjects: Subjects, held: Holdings, subject: SubjectId): Duty {
    const state = stateOf(subjects, held, subject);
    if (settled(state)) {
        return dutyNothing;
    }
    return lenient(state) ? subjects.lenient(subject) : subjects.duty(subject);
}

// Removes what is known about the parts of the subject.
export function settle(subjects: Subjects, held: mut<Holdings>, subject: SubjectId): void {
    if (subjects.firstBelow(subject) === null) {
        return;
    }
    let open = new IdList<Subject>();
    open.append(subject);
    while (open.count() !== 0) {
        let part = subjects.firstBelow(open.pop());
        while (part !== null) {
            held.set(part, null);
            open.append(part);
            part = subjects.next(part);
        }
    }
}

// The first part that can be missing, in order of declaration and from outside to inside.
export function hole(subjects: Subjects, held: Holdings, subject: SubjectId): SubjectId | null {
    let found: SubjectId | null = null;
    let least: uint32 = 0;
    let part = subjects.firstBelow(subject);
    while (part !== null) {
        const row = subjects.at(part);
        if (is<FieldSubject>(row) && (found === null || row.position < least)) {
            const missing = whole(stateOf(subjects, held, part)) ? hole(subjects, held, part) : part;
            if (missing !== null) {
                found = missing;
                least = row.position;
            }
        }
        part = subjects.next(part);
    }
    return found;
}

export function arrived(subjects: Subjects, held: Holdings, first: SubjectId, second: SubjectId): SubjectId | null {
    const arrival = subjects.knownArrival(first, second);
    return arrival !== null && held.get(arrival) !== null ? arrival : null;
}
