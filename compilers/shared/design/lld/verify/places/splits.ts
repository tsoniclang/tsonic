/** [lld]
 * Owns: the loans of the two halves, and the part of the source in which they lie
 * Excludes: loans in general, and what overlaps, which is in `flow/regions`
 */

import { design } from "../../design.js";
import type { Split } from "../../core/operations/split.js";
import type { RegionId } from "../../flow/regions.js";
import type { mut, uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Ledger } from "./access.js";
import { type Reached } from "../state/entries.js";
import { type Lending, type SupportId } from "../state/supports.js";

export function separate(ledger: mut<Ledger>, held: Lending, at: Reached, other: RegionId): boolean {
    design();
}

export function halves(ledger: mut<Ledger>, row: Split, split: uint32, loans: mut<List<SupportId>>): void {
    design();
}
