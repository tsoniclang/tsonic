/** [lld]
 * Owns: The ledger of loans, reverse dependencies and the regions a place reaches
 * On crossing an independent shared loan retain the extent of its origin.
 * Keep that extent through projections and arm filtering, independently of
 * permissions still required from an intervening variable.
 * Preserve the right on the backing through projections and reborrows.
 * Excludes: Deciding conflicts or making findings
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { Body } from "../../core/bodies/body.js";
import type { OperationInputs } from "../../core/bodies/inputs.js";
import type { Course } from "../effects/course.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type PlaceId } from "../../core/storage/place.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type borrow, type mut, type origins, type uint32 } from "../../platform/core.js";
import { type TypeId } from "../../types/rows/type-rows.js";
import { Entry, Reach } from "../state/entries.js";
import type { Evidence } from "../state/evidence.js";
import type { Records } from "./records.js";
import type { Comparisons } from "./demands.js";
import { UseEvidence } from "./chains.js";
import { Makers } from "../state/makers.js";
import type { Scopes } from "../state/scopes.js";
import { Storage } from "../state/storage.js";
import type { Suppliers } from "../effects/suppliers.js";
import { type Lending, type SupportId, Supports } from "../state/supports.js";

export function independent(entry: Entry): boolean {
    design();
}

export class Ledger {
    readonly body: borrow<Body, course>;
    readonly evidence: borrow<Evidence, course>;
    readonly inputs: borrow<OperationInputs, course>;
    readonly records: borrow<Records, records>;
    readonly scopes: borrow<Scopes, records>;
    readonly comparisons: borrow<Comparisons, records>;
    point: uint32 | null;
    observing: uint32 | null;
    /** [lld] Pairs of a broken field cell and its conflicting operation, collected during the final loan walk. */
    brokenFields: PairIndex;
    uses: UseEvidence;
    readonly suppliers: borrow<Suppliers, suppliers>;
    storage: origins<Storage, course>;
    supports: Supports;
    firsts: Uint32Vector;
    lasts: Uint32Vector;
    nexts: Uint32Vector;
    pairs: PairIndex;
    present: Uint32Vector;
    outerFirst: Uint32Vector;
    outerNext: Uint32Vector;
    makers: Makers;
    loopSources: Uint32Vector;
    begun: uint32 | null;
    unlocked: IdList<Slot>;
    lenders: IdList<Slot>;
    work: uint32;

    constructor(course: Course, records: Records, suppliers: Suppliers) {
        design();
    }

    rootOf(region: RegionId): SlotId {
        design();
    }

    begin(this: mut<Ledger>, operation: OperationId): void {
        design();
    }

    operation(): OperationId {
        design();
    }

    waits(slot: SlotId): boolean {
        design();
    }

    supportOf(this: mut<Ledger>, held: Lending, cell: RegionId): SupportId {
        design();
    }

    spent(this: mut<Ledger>): uint32 {
        design();
    }

    clear(this: mut<Ledger>, held: mut<Lending>, cells: IdList<Region>): void {
        design();
    }

    store(this: mut<Ledger>, held: mut<Lending>, cell: RegionId, support: SupportId): void {
        design();
    }

    joined(this: mut<Ledger>, cell: RegionId, left: SupportId | null, right: SupportId | null): SupportId | null {
        design();
    }

    idle(slot: SlotId): boolean {
        design();
    }

    over(cell: RegionId): boolean {
        design();
    }

    reach(this: mut<Ledger>, held: Lending, id: PlaceId): Reach | null {
        design();
    }

    behind(this: mut<Ledger>, held: Lending, id: SlotId): Reach {
        design();
    }

    elements(this: mut<Ledger>, held: Lending, id: SlotId, type: TypeId): Reach {
        design();
    }

    lasting(reach: Reach): boolean {
        design();
    }

    keep(reach: mut<Reach>, view: TypeId): void {
        design();
    }

    cleaned(this: mut<Ledger>, held: Lending, region: RegionId, type: TypeId): IdList<Region> {
        design();
    }

    list(this: mut<Ledger>, cell: RegionId): void {
        design();
    }

    damaged(this: mut<Ledger>, held: Lending): boolean {
        design();
    }
}
