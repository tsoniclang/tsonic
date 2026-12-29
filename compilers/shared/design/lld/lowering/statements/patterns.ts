/** [lld]
 * Owns: lowering `Unpacking`, `UnpackingList` and `Expecting`
 * Excludes: typing defaults, computing releases
 */

import { design } from "../../design.js";
import { type mut } from "../../platform/core.js";
import type { PatternDelivery } from "../../core/bodies/statements.js";
import type { SlotId } from "../../core/storage/slot.js";
import type { Origin } from "../../core/storage/origin.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import type { TypedRows } from "../../typing/rows/body.js";
import { type Expecting, Unpacking, type UnpackingList, type Sequence } from "../../typing/rows/statements.js";
import type { LocalId } from "../../typing/rows/locals.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Resolve binding identity before lowering a pattern. A part transferred
 * directly to a name of the same type and access acquires the authored
 * binding at the destructure statement, in the enclosing scope. A default,
 * a conversion or another intervening operation keeps separate storage.
 * Only inputs introduced by this pattern can supply a direct binding.
 */
export class PatternBindings {
    constructor(rows: TypedRows, group: Sequence) {
        design();
    }

    /** [lld] Return the declaration owning the part or the part itself. */
    destination(input: LocalId): LocalId {
        design();
    }

    /** [lld] Reserve the authored local and the optional checked staging slot. */
    declare(this: mut<PatternBindings>, frame: mut<Frame>, rows: TypedRows, input: LocalId): void {
        design();
    }

    /** [lld] Return the slot taking the element at the original unpack operation. */
    storage(frame: Frame, input: LocalId): SlotId {
        design();
    }

    /** [lld] Move the checked element exactly once after its length check. */
    deliver(frame: mut<Frame>, rows: TypedRows, action: Expecting, origin: Origin): PatternDelivery | null {
        design();
    }

    /** [lld] Identify a declaration already acquired by the pattern. */
    input(destination: LocalId): LocalId | null {
        design();
    }
}

/** [lld]
 * Visit one source, ordered selectors, field positions, holes and rest.
 * UnpackingList transfers the parts atomically. Leave holes unbound.
 * Use the same storage for Part.binding and the named element in
 * UnpackList. A staged element occupies that binding until the check
 * succeeds. The authored local remains declared by this pattern in
 * the enclosing scope and is filled at PatternDelivery.acquire.
 * Name the count and skipped storage from that same acquisition when present.
 * A rest part names the tail binding. Records have neither count nor skipped storage.
 * Keep later checks, defaults and declarations in source order. Failure
 * preserves the earlier acquisitions and skips all later work.
 */
export function unpack(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    action: Unpacking | UnpackingList,
    bindings: mut<PatternBindings>,
): void {
    design();
}

/** [lld] At this exact sequence position, attach the limit and emit Bound at PatternCheck.check. */
export function expect(
    frame: mut<Frame>,
    rows: TypedRows,
    node: NodeId,
    action: Expecting,
    bindings: PatternBindings | null,
): void {
    design();
}
