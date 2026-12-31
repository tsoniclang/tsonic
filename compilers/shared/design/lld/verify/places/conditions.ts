/** [lld]
 * Owns: For each choice: whether an arm can be reached, and what the tests before it leave there of the value in a
 *   place
 * Excludes: How long that lasts
 */

import { design } from "../../design.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Id } from "../../base/identity/id.js";
import type { Body } from "../../core/bodies/body.js";
import type { ConstantId } from "../../core/storage/constant.js";
import { Fillers } from "../../core/bodies/fillers.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type PlaceId } from "../../core/storage/place.js";
import type { Reports } from "../../diagnostics/reports.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import type { Course } from "../effects/course.js";
import { type Duty } from "../state/evidence.js";
import { type StateId } from "../state/state.js";

export class Found implements ImplicitlyCopyable {
    readonly place: PlaceId;
    readonly state: StateId;
    readonly rest: Id<Found> | null;

    constructor(place: PlaceId, state: StateId, rest: Id<Found> | null) {
        design();
    }
}

export class Way implements ImplicitlyCopyable {
    readonly reached: boolean;
    readonly first: Id<Found> | null;
    readonly count: uint32;

    constructor(reached: boolean, first: Id<Found> | null, count: uint32) {
        this.reached = reached;
        this.first = first;
        this.count = count;
    }
}

class Ways implements ImplicitlyCopyable {
    readonly yes: Way;
    readonly no: Way;

    constructor(yes: Way, no: Way) {
        design();
    }

    of(taken: boolean): Way {
        design();
    }
    tells(): boolean {
        design();
    }
}

export function invalidates(body: Body, basis: PlaceId, changed: PlaceId): boolean {
    design();
}

export class Conditions {
    constructor(body: Body) {
        design();
    }

    way(choice: OperationId, taken: boolean): Way {
        design();
    }

    at(id: Id<Found>): Found {
        design();
    }

    note(this: mut<Conditions>, choice: OperationId, ways: Ways): void {
        design();
    }

    with(this: mut<Conditions>, way: Way, place: PlaceId, state: StateId): Way {
        design();
    }

    about(body: Body, way: Way, place: PlaceId): StateId | null {
        design();
    }
}

export interface ConditionFacts {
    truth(constant: ConstantId): boolean | null;
    duty(type: TypeId): Duty;
    armCount(type: TypeId): uint32;
    arm(type: TypeId, position: uint32): TypeId;
    completes(id: OperationId): boolean;
}

/** [lld]
 * For a test of a union with an end or a finish, bound each answer by the
 * duties of the remaining arms. If all need nothing the answer owes no end,
 * including on the fallback of a coalescing expression. Preserve the declared
 * duty if an arm is unknown. A possible replacement invalidates the bound.
 * Both verification and replay use this rule.
 */
export function conditionsOf(course: Course, fillers: Fillers, reports: mut<Reports>): Conditions | null {
    design();
}

export function checkedConditions(code: Verified, evidence: ConditionFacts): Conditions {
    design();
}
