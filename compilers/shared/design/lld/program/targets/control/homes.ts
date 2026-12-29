/** [lld] Index the bindings of a selected body and its resumable traversal positions. */

import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { BindingRef, BodyStamp, ScopeRef } from "../../../core/bodies/structure.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { Element, Scalar } from "../../../core/operations/control.js";
import type { Slot, SlotId } from "../../../core/storage/slot.js";
import type { mut } from "../../../platform/core.js";

/** [lld] Preserve the order of structure bindings, then proof-only slots, then scalar counters. */
export class Homes {
    /** [lld] Proof slot of each non-synthetic binding. */
    readonly slots: Uint32Vector;
    /** [lld] One-based scope reference for each proof scope. */
    readonly scopes: Uint32Vector;
    /** [lld] Binding of the saved text for each separate scalar position, in allocation order. */
    scalars: Uint32Vector;

    /** [lld] Index scope and slot identities once, rejecting duplicate locals. */
    constructor(code: Verified) {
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

    /** [lld]
     * For a source live over a suspension keep the delivered element's checked
     * index or reserve a separate scalar counter. Never count characters by
     * their representation, and never use the delivered item as the counter.
     */
    retain(this: mut<Homes>, source: SlotId, step: Element | Scalar): void {
        design();
    }

    /** [lld] The counter paired with this live source, if any, in the same body. */
    progress(source: BindingRef): BindingRef | null {
        design();
    }
}
