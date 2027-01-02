/** [lld]
 * Owns: Which releases of a body can end with an error, and at which scope and operation one does
 * Record the whole local for an owner release of the entire binding. A loan,
 * a field and an owner outside the body still use the release of their type.
 * At an owned slot of a written form read the possible failure of its joined
 * end before closing over suppliers. The ordinary proof has no such addition.
 * Excludes: Where the error goes
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Body } from "../../core/bodies/body.js";
import type { PlaceId } from "../../core/storage/place.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type SlotId } from "../../core/storage/slot.js";
import { FunctionEnds } from "../../core/bodies/verified.js";
import { type mut, type owned, type uint32 } from "../../platform/core.js";
import type { TypeId, TypeRow } from "../../types/rows/type-rows.js";
import { EndReasons } from "../effects/escapes.js";
import type { Course } from "../effects/course.js";
import type { Evidence } from "../state/evidence.js";
import { type ListId } from "../places/lists.js";
import type { Records } from "../places/records.js";
import type { Suppliers } from "../effects/suppliers.js";

export function owning(body: Body): IdList<TypeRow> {
    design();
}

export function changing(body: Body, evidence: Evidence): IdList<TypeRow> {
    design();
}

export function uncertain(course: Course, types: IdList<TypeRow>): boolean {
    design();
}

/** [lld] Check whether ending this type can fail at the requested stage,
 * including the release hooks of its remaining components. Use the same
 * question for the checked application and the join of range obligations. */
export function releaseFails(course: Course, type: TypeId): boolean {
    design();
}

export class Fallible {
    reasons: EndReasons;
    any: boolean;

    constructor(course: Course, suppliers: Suppliers) {
        design();
    }

    /** [lld] A replaced part can fail if its own type or its written place can fail.
     * Use this decision both for recording the transfer and for publishing the end. */
    part(this: mut<Fallible>, place: PlaceId): boolean {
        design();
    }

    /** [lld] An element release can fail if its type can fail here or a member
     * of this joined body needs a failure at the same shortening operation.
     * Both the ownership walk and publication use this single answer. */
    range(this: mut<Fallible>, operation: OperationId, element: TypeId): boolean {
        design();
    }

    type(this: mut<Fallible>, type: TypeId): boolean {
        design();
    }

    slot(this: mut<Fallible>, slot: SlotId): boolean {
        design();
    }

    takeEnds(this: owned<Fallible>): FunctionEnds {
        design();
    }

    list(this: mut<Fallible>, records: Records, list: ListId): uint32 {
        design();
    }

    atPoint(scope: ScopeId | null, operation: OperationId, point: uint32 | null): boolean {
        design();
    }

    note(
        this: mut<Fallible>,
        scope: ScopeId | null,
        operation: OperationId,
        point: uint32 | null,
        reason: uint32,
    ): void {
        design();
    }

    departure(this: mut<Fallible>, scope: ScopeId, operation: OperationId): void {
        design();
    }

    first(scope: ScopeId): uint32 {
        design();
    }

    at(scope: ScopeId | null, operation: OperationId): boolean {
        design();
    }
}
