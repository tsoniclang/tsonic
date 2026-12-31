/** [lld]
 * Owns: Cells, entries and supports, each stored once
 * Include the extent of a shared origin in each entry key. Preserve
 * distinct alternatives when required cells and projection are equal.
 * Include the read right on the backing in the entry key.
 * Excludes: What an operation does
 */

import { design } from "../../design.js";
import { Id } from "../../base/identity/id.js";
import { IdList } from "../../base/identity/list.js";
import { IdSets, type SetId } from "../../base/identity/sets.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { Facts } from "../../flow/facts.js";
import type { Region } from "../../flow/regions.js";
import { type ImplicitlyCopyable, type mut, type uint32 } from "../../platform/core.js";
import { type Crossing, Entry } from "./entries.js";

export class Support implements ImplicitlyCopyable {
    readonly entries: SetId<Entry>;
    readonly breaks: SetId<OperationRow>;

    readonly waits: SetId<Crossing>;

    constructor(entries: SetId<Entry>, breaks: SetId<OperationRow>, waits: SetId<Crossing>) {
        design();
    }

    broken(): boolean {
        design();
    }
}

export type SupportId = Id<Support>;

export type Lending = Facts<Region, Support>;

export function noSupport(): SupportId {
    design();
}

export class Supports {
    cells: IdSets<Region>;
    entries: IdSets<Entry>;
    operations: IdSets<OperationRow>;
    waits: IdSets<Crossing>;
    constructor() {
        design();
    }

    at(id: SupportId): Support {
        design();
    }
    entry(id: Id<Entry>): Entry {
        design();
    }

    entryId(id: SupportId, position: uint32): Id<Entry> {
        design();
    }

    entryAt(id: SupportId, position: uint32): Entry {
        design();
    }

    entryCount(id: SupportId): uint32 {
        design();
    }

    needs(this: mut<Supports>, id: SupportId): SetId<Region> {
        design();
    }

    cleans(id: SupportId): boolean {
        design();
    }

    cleaning(this: mut<Supports>, id: SupportId): SupportId {
        design();
    }

    delay(this: mut<Supports>, id: SupportId, grant: Id<Crossing>): SupportId {
        design();
    }

    withEntry(this: mut<Supports>, id: SupportId, row: Entry): SupportId {
        design();
    }

    brokenAt(this: mut<Supports>, id: SupportId, index: uint32, by: OperationId): SupportId {
        design();
    }

    conflicts(this: mut<Supports>, id: SupportId, selected: IdList<Entry>, by: OperationId): SupportId {
        design();
    }

    whole(this: mut<Supports>, id: SupportId): SupportId {
        design();
    }

    union(this: mut<Supports>, left: SupportId, right: SupportId): SupportId {
        design();
    }
}
