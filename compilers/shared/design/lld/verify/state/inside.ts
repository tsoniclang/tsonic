/** [lld]
 * Owns: The places that a loan from a call can refer to, and the cells in them
 * Data and work: For a mutable result, follow a read edge if the referred
 *   storage can lead to the requested type through UnsafeCell. Use the
 *   cached placement for its backing. Preserve the parent loans on that
 *   path. The authority for exclusive access does not extend their lifetime.
 *   Mark the backing reached across the read edge. Keep it separate from
 *   a path with authority to write, even when both lead to the same place.
 * Excludes: Which types fit
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { Region, RegionId } from "../../flow/regions.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { TypeId } from "../../types/rows/type-rows.js";
import { Entry, Reached } from "./entries.js";
import type { Storage } from "./storage.js";
import { type Lending, type SupportId, type Supports } from "./supports.js";

export class Cells {
    readonly positions: uint32;
    readonly loose: boolean;

    constructor(storage: mut<Storage>, region: RegionId, type: TypeId, owned: boolean) {
        design();
    }

    count(position: uint32): uint32 {
        design();
    }
    at(position: uint32, next: uint32): RegionId {
        design();
    }
}

export function loanCells(storage: mut<Storage>, region: RegionId, result: mut<IdList<Region>>): void {
    design();
}

export function positionCells(storage: mut<Storage>, region: RegionId, type: TypeId, position: uint32): IdList<Region> {
    design();
}

export function usualIn(storage: mut<Storage>, supports: mut<Supports>, cell: RegionId): SupportId {
    design();
}

export function supportIn(storage: mut<Storage>, supports: mut<Supports>, held: Lending, cell: RegionId): SupportId {
    design();
}

export function landings(
    storage: mut<Storage>,
    supports: mut<Supports>,
    held: Lending,
    entry: Entry,
    type: TypeId,
): List<Reached> {
    design();
}
