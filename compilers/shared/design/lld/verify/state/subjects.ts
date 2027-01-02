/** [lld]
 * Owns: What the state is about: a slot, a field of another subject, or which of two fields arrived first. One id for
 *   each, and the fields below a subject
 * A physical-only join adds plain storage duty to an otherwise empty slot.
 * For a written form, require release at every owned slot of an end-bound
 * declared type. Never drop a finish duty or impose a duty on a loan.
 * Excludes: State
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { Origin } from "../../core/storage/origin.js";
import { type PlaceId } from "../../core/storage/place.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type borrow, type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { type Duty, type Evidence } from "./evidence.js";

export class SlotSubject implements ImplicitlyCopyable {
    readonly slot: SlotId;
    readonly type: TypeId;
    readonly duty: Duty;

    constructor(slot: SlotId, type: TypeId, duty: Duty) {
        design();
    }
}

export class FieldSubject implements ImplicitlyCopyable {
    readonly object: Id<Subject>;
    readonly position: uint32;
    readonly type: TypeId;
    readonly duty: Duty;
    readonly origin: Origin | null;

    constructor(object: Id<Subject>, position: uint32, type: TypeId, duty: Duty, origin: Origin | null) {
        design();
    }
}

export class ArrivalSubject implements ImplicitlyCopyable {
    readonly first: Id<Subject>;
    readonly second: Id<Subject>;

    constructor(first: Id<Subject>, second: Id<Subject>) {
        design();
    }
}

export type Subject = SlotSubject | FieldSubject | ArrivalSubject;
export type SubjectId = Id<Subject>;

export class Target implements ImplicitlyCopyable {
    readonly subject: SubjectId;
    readonly whole: boolean;

    constructor(subject: SubjectId, whole: boolean) {
        design();
    }
}

export function dutyOf(evidence: Evidence, judges: boolean, type: TypeId): Duty {
    design();
}

/** [lld] Apply the additional duty of the written slot or displaced place.
 * Never replace an obligation to finish explicitly by automatic release. */
export function joinedDuty(ordinary: Duty, joined: uint32): Duty {
    design();
}

export class Subjects {
    private readonly body: borrow<Body, body>;
    private readonly evidence: borrow<Evidence, evidence>;

    constructor(body: Body, evidence: Evidence, judges: boolean) {
        design();
    }

    at(id: SubjectId): borrow<Subject, this> {
        design();
    }
    count(): uint32 {
        design();
    }

    parts(id: SubjectId): uint32 {
        design();
    }

    scopeParts(scope: ScopeId): uint32 {
        design();
    }

    slot(id: SlotId): SubjectId {
        design();
    }

    firstBelow(id: SubjectId): SubjectId | null {
        design();
    }
    next(id: SubjectId): SubjectId | null {
        design();
    }

    field(this: mut<Subjects>, object: SubjectId, position: uint32): SubjectId {
        design();
    }

    arrival(this: mut<Subjects>, first: SubjectId, second: SubjectId): SubjectId {
        design();
    }

    knownArrival(first: SubjectId, second: SubjectId): SubjectId | null {
        design();
    }

    type(id: SubjectId): TypeId {
        design();
    }

    duty(id: SubjectId): Duty {
        design();
    }

    lenient(id: SubjectId): Duty {
        design();
    }

    finishes(id: SubjectId): boolean {
        design();
    }

    /** [lld]
     * An owned union can have less work than its declared duty. Include
     * implicit ends as well as explicit finishes. An empty arm can still be
     * occupied while owing no end.
     */
    varies(id: SubjectId): boolean {
        design();
    }

    fieldCount(id: SubjectId): uint32 {
        design();
    }

    object(id: SubjectId): SubjectId {
        design();
    }

    root(id: SubjectId): SlotId {
        design();
    }

    payload(id: PlaceId): boolean {
        design();
    }

    target(this: mut<Subjects>, id: PlaceId): Target | null {
        design();
    }
}
