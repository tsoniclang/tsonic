/** [lld]
 * Owns: `LoanEdge`, and the edges and uses while they are collected
 */

import { design } from "../../design.js";
import { type Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { PlaceId } from "../../core/storage/place.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { PlaceStart } from "./place.js";

export class LentPlace implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly place: PlaceId;
    readonly steps: uint32;
    /** [lld]
     * Carry PlaceStart.whole with the number of remaining steps. Narrowing
     * to a union arm preserves the referent even with a nonempty path.
     */
    readonly whole: boolean;

    constructor(body: uint32, place: PlaceId, start: PlaceStart) {
        design();
    }
}

export class LoanEdge implements ImplicitlyCopyable {
    readonly from: uint32;
    readonly to: uint32;
    readonly same: boolean;
    readonly crosses: boolean;
    readonly place: LentPlace | null;

    constructor(from: uint32, to: uint32, same: boolean, crosses: boolean, place: LentPlace | null) {
        design();
    }
}

/** [lld]
 * Keep each reached write at its operation in the selected body. The two
 * existing node indexes head separate chains for replacement and change
 * of a part. Zero ends a chain, otherwise subtract one for the write row.
 */
export class LoanWrite implements ImplicitlyCopyable {
    readonly body: uint32;
    readonly operation: OperationId;
    readonly previous: uint32;

    constructor(body: uint32, operation: OperationId, previous: uint32) {
        design();
    }
}

export class LoanTable {
    edges: List<LoanEdge>;
    writes: List<LoanWrite>;
    replaced: Uint32Vector;
    changed: Uint32Vector;
    compared: Uint32Vector;
    owned: Uint32Vector;

    constructor(nodes: uint32) {
        design();
    }

    same(this: mut<LoanTable>, from: uint32 | null, to: uint32 | null): void {
        design();
    }

    unify(this: mut<LoanTable>, left: uint32, right: uint32): void {
        design();
    }

    lend(this: mut<LoanTable>, start: PlaceStart, to: uint32, body: uint32, place: PlaceId): void {
        design();
    }

    part(this: mut<LoanTable>, from: uint32, to: uint32, crosses: boolean): void {
        design();
    }

    change(this: mut<LoanTable>, node: uint32, whole: boolean, body: uint32, operation: OperationId): void {
        design();
    }

    write(this: mut<LoanTable>, start: PlaceStart, body: uint32, operation: OperationId): void {
        design();
    }
}
