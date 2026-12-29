/** [lld]
 * Owns: Binding homes, slot state, traversal counters and cleanup storage for one selected body.
 * Compute requirements from verified operations, supports, releases and frames once.
 * Distinguish proof slots from actual producers. Preserve the slot identities used by cleanup.
 * Excludes: Choosing expression access or a native layout.
 */

import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Fillers } from "../../../core/bodies/fillers.js";
import type { Support } from "../../../core/bodies/release.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { BindingRef, BodyStamp, ScopeRef } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import type { borrow, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Facts } from "../selection/facts.js";
import type { Initializations } from "./exits.js";

/** [lld]
 * One row per verified slot. Combine selected loan writes with captures,
 * conditional presence, live parts, use counts and support across pauses.
 * Each dependent selector or backing is also a demand. Keep the rights
 * at their source slot. Mark the backing of a result as escaping.
 */
export class SlotState {
    captured: boolean;
    changed: boolean;
    conditional: boolean;
    partial: boolean;
    suspended: boolean;
    advance: SlotId | null;
    escapes: boolean;
    written: boolean;
    rights: List<Support>;
    demands: uint32;
    backing: boolean;

    constructor() {
        design();
    }
}

/** [lld] Preserve the order of structure bindings followed by proof-only slots. */
export class Homes {
    /** [lld] Proof slot of each non-synthetic binding. */
    readonly slots: Uint32Vector;
    /** [lld] One-based scope reference for each proof scope. */
    readonly scopes: Uint32Vector;
    /** [lld] Direct completion ownership shared by departures and cleanup. */
    readonly initial: Initializations;
    /** [lld] Number of verified value uses of each slot, excluding puts. */
    readonly consumers: Uint32Vector;

    /** [lld]
     * Index scope and slot identities once, rejecting duplicate locals.
     * Close frame requirements before deciding which installs may use a computed value.
     * For each suspended traversal retain its checked element index or lowered scalar
     * counter, marking that counter suspended and written before testing any supply.
     */
    constructor(code: Verified, selected: Facts, number: uint32, points: PointUses, makers: Fillers) {
        design();
    }

    /** [lld] Read the closed facts at this slot in the indexed body. */
    state(slot: SlotId): borrow<SlotState, this> {
        design();
    }

    /** [lld] A release or installation needs this slot and no structural producer supplies it. */
    required(position: uint32): boolean {
        design();
    }

    /** [lld] This slot has a binding producer, including a separate installation or a frame delivery. */
    supplied(slot: SlotId): boolean {
        design();
    }

    /** [lld]
     * A separate installation can consume its own computed value only for
     * a single-use temporary with no capture, suspension or backing duty.
     * Require the verified maker and write, in order at the same occurrence
     * or joined at the child's exact acquisition point.
     */
    computed(write: OperationId): boolean {
        design();
    }

    /** [lld] Stamp the selected binding of this proof slot. */
    binding(owner: BodyStamp, slot: SlotId): BindingRef {
        design();
    }

    /** [lld] Require the enclosing scope of the slot in this selection. */
    scope(owner: BodyStamp, slot: Slot): ScopeRef {
        design();
    }

    /** [lld] The counter paired with this live source, if any, in the same body. */
    progress(source: BindingRef): BindingRef | null {
        design();
    }
}
