/** [lld]
 * Owns: Resolve comparisons of place paths, backing storage and lock identity
 * Excludes: Deciding which observations to request
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { BodyRows } from "../../core/bodies/body.js";
import type { Ledger } from "./access.js";
import { type Lending, type SupportId } from "../state/supports.js";
import type { RegionId, Regions } from "../../flow/regions.js";
import { type mut, type uint32 } from "../../platform/core.js";
import type { Course } from "../effects/course.js";
import type { Entry, Reached, Touch } from "../state/entries.js";
import type { Storage } from "../state/storage.js";
import type { Records } from "./records.js";

export function internal(storage: Storage, target: RegionId, backing: RegionId): boolean {
    design();
}

/** [lld]
 * A change invalidates a projection that depends on an overlapping shared
 * origin, including after a test or join. Keep direct fields disjoint.
 */
export function cuts(ledger: Ledger, cell: RegionId, entry: Entry, region: RegionId, touch: Touch): boolean {
    design();
}

export function follows(ledger: mut<Ledger>, held: Lending, cell: RegionId, support: SupportId): boolean {
    design();
}

export function viaFailedLoop(ledger: mut<Ledger>, entry: Entry): boolean {
    design();
}

export function dependents(ledger: mut<Ledger>, id: SupportId, parent: RegionId): IdList<Entry> {
    design();
}

export function joint(ledger: mut<Ledger>, held: Lending, at: Reached, cell: RegionId, entry: Entry): boolean {
    design();
}

export function basis(rows: BodyRows, regions: Regions, entry: Entry): uint32 {
    design();
}

export function solveComparisons(course: Course, records: mut<Records>): void {
    design();
}
