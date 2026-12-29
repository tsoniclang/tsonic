/** [lld]
 * Owns: Check simultaneous transfers for loans into the moved owner and conflicting rights
 * Excludes: Choosing the caller's storage
 */

import { design } from "../../design.js";
import type { OperationId } from "../../core/operations/operation.js";
import { Slot, type SlotId } from "../../core/storage/slot.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import type { Evidence } from "../state/evidence.js";
import type { Ledger } from "../places/access.js";
import { Misuse } from "../places/journal.js";
import type { Entry, Reach } from "../state/entries.js";
import type { Lending, SupportId } from "../state/supports.js";

export function launched(
    ledger: mut<Ledger>,
    held: mut<Lending>,
    loans: List<SupportId>,
    operation: OperationId,
): Misuse | null {
    design();
}

export function selfLoan(ledger: Ledger, operation: OperationId, entry: Entry, position: uint32): Misuse {
    design();
}

export function combinesGrants(evidence: Evidence, slot: Slot, position: uint32): boolean {
    design();
}

export function returning(ledger: mut<Ledger>, held: Lending, operation: OperationId): Misuse | null {
    design();
}

export function packed(ledger: Ledger, reach: Reach): boolean {
    design();
}

export function handoff(ledger: mut<Ledger>, held: Lending, slot: SlotId, operation: OperationId): Misuse | null {
    design();
}
