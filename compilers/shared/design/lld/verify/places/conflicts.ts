/** [lld]
 * Owns: Invalidate grants for an access, a scope end or a suspension. Charge matching input crossings when a holder is
 *   needed
 * A write through an interior grant reads its shared backing. Writes to
 * that backing still break dependent loans, including delayed grants.
 * Excludes: Path construction and findings
 */

import { design } from "../../design.js";
import { type SetId } from "../../base/identity/sets.js";
import type { ScopeId } from "../../core/storage/marks.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type SlotId } from "../../core/storage/slot.js";
import type { Region } from "../../flow/regions.js";
import { type mut } from "../../platform/core.js";
import { by, Reached, Touch } from "../state/entries.js";
import type { Crossings } from "../effects/crossings.js";
import { type Lending } from "../state/supports.js";
import type { Endings } from "./uses.js";
import type { Ledger } from "./access.js";

export function part(ledger: mut<Ledger>, held: mut<Lending>, scope: ScopeId, kept: SetId<Region>): void {
    design();
}

/** [lld]
 * During final observation record the affected holder cell and breaking
 * operation at the same decision that actually invalidates a grant.
 */
export function strike(ledger: mut<Ledger>, held: mut<Lending>, at: Reached, touch: Touch): void {
    design();
}

export function start(ledger: mut<Ledger>, held: mut<Lending>, slot: SlotId, by: OperationId): void {
    design();
}

export function witness(ledger: mut<Ledger>, held: Lending, crossings: mut<Crossings>): void {
    design();
}

/** [lld] At a release skip lenders that have already ended. An ordinary wait has no release cursor. */
export function suspend(
    ledger: mut<Ledger>,
    held: mut<Lending>,
    crossings: mut<Crossings>,
    endings: Endings | null,
): void {
    design();
}
