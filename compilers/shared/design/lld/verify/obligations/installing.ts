/** [lld]
 * Owns: Puts the loans of a value into the cells of the place that gets it
 * Data and work: A position of an owned result protected by a no-source field
 *   cannot receive loans from the enclosing collection. Check the
 *   position on the result type even when the input places are pooled.
 * Excludes: What an operation does
 */

import { design } from "../../design.js";
import { IdList } from "../../base/identity/list.js";
import type { OperationId } from "../../core/operations/operation.js";
import type { Borrow } from "../../core/operations/transfer.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { Region } from "../../flow/regions.js";
import { type mut } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Ledger } from "../places/access.js";
import { type Reach } from "../state/entries.js";
import { type Lending, type SupportId } from "../state/supports.js";

export function fresh(ledger: mut<Ledger>, held: Lending, reach: Reach): void {
    design();
}

export function reborrow(ledger: mut<Ledger>, held: Lending, row: Borrow, operation: OperationId): void {
    design();
}

export function chosen(
    ledger: mut<Ledger>,
    loans: List<SupportId>,
    reach: Reach,
    value: SlotId,
    filler: OperationId,
): void {
    design();
}

export function install(ledger: mut<Ledger>, held: mut<Lending>, loans: List<SupportId>, reach: Reach): void {
    design();
}

export function fill(
    ledger: mut<Ledger>,
    held: mut<Lending>,
    loans: List<SupportId>,
    result: SlotId,
    cells: mut<IdList<Region>>,
): void {
    design();
}
