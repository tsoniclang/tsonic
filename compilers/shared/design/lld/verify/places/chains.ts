/** [lld]
 * Owns: Store observed uses and materialize their supplying supports, projections and required parents
 * Excludes: Changing loan state
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import type { Facts } from "../../core/bodies/verified.js";
import { Support, type Start, type StartId } from "../../core/bodies/release.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type PlaceId } from "../../core/storage/place.js";
import { Run, type VerifiedPool } from "../../core/storage/run.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type PassingMode } from "../../types/rows/type-rows.js";
import { NewPlace } from "./journal.js";
import type { Records } from "./records.js";
import type { OperandUse } from "../../core/bodies/accesses.js";

export type Path = PlaceId | SlotId;

export class Link implements ImplicitlyCopyable {
    readonly place: Path;
    readonly access: PassingMode;
    readonly grant: OperationId | null;
    readonly required: boolean;
    readonly child: uint32 | null;

    constructor(place: Path, access: PassingMode, grant: OperationId | null, required: boolean, child: uint32 | null) {
        design();
    }
}

export class Trace implements ImplicitlyCopyable {
    readonly at: Path;
    readonly root: uint32;
    readonly point: uint32;

    constructor(at: Path, root: uint32, point: uint32) {
        design();
    }
}

export class Chains {
    constructor() {
        design();
    }

    at(index: uint32): Link {
        design();
    }

    add(this: mut<Chains>, link: Link): uint32 {
        design();
    }

    /** [lld]
     * Establish reborrow before interning a slot as a place. An explicit
     * granted place identifies the backing. A slot inferred from a region
     * proves only whose lifetime supports the value. Recreating the loan
     * requires an exact grant at every link, no required parent and no
     * further projection through a parent. Forwarding cannot restore
     * permission lost earlier in the chain.
     */
    publish(
        this: mut<Chains>,
        records: Records,
        places: mut<List<NewPlace>>,
        facts: mut<Facts>,
        trace: Trace,
    ): Id<Support> {
        design();
    }
}

export class UseRights implements ImplicitlyCopyable {
    readonly support: Run<Support, VerifiedPool>;
    readonly until: Run<Start, VerifiedPool>;

    constructor(support: Run<Support, VerifiedPool>, until: Run<Start, VerifiedPool>) {
        design();
    }
}

export class UseEvidence {
    chains: Chains;

    constructor() {
        design();
    }

    start(this: mut<UseEvidence>, point: uint32, id: StartId): void {
        design();
    }

    note(this: mut<UseEvidence>, operation: OperationId | null, index: uint32, row: Trace, waiting: boolean): void {
        design();
    }

    forOperation(
        this: mut<UseEvidence>,
        records: Records,
        facts: mut<Facts>,
        places: mut<List<NewPlace>>,
        operation: OperationId,
        order: uint32,
    ): UseRights {
        design();
    }

    endEvidence(point: uint32, slot: SlotId): uint32 | null {
        design();
    }

    forAction(
        this: mut<UseEvidence>,
        records: Records,
        facts: mut<Facts>,
        places: mut<List<NewPlace>>,
        point: uint32,
        use: OperandUse,
    ): UseRights {
        design();
    }

    forLive(facts: mut<Facts>, operation: OperationId, slot: SlotId): UseRights {
        design();
    }

    forLiveAt(
        this: mut<UseEvidence>,
        records: Records,
        facts: mut<Facts>,
        places: mut<List<NewPlace>>,
        point: uint32,
        slot: SlotId,
    ): UseRights {
        design();
    }
}
