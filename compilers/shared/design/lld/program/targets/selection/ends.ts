/** [lld]
 * Owns: Close callable and interface release work over their selected suppliers
 * Use one supplier index. A callable has no supplier, only entries without
 * environments, internal environments or a possible outside supplier.
 * Each reached implementation delivery identifies an internal supplier
 * of its interface, even for an interface without methods. Keep the
 * strongest requirement. No known supplier is insufficient proof.
 * Excludes: Erasing explicit native storage or changing the verified program
 */

import { design } from "../../../design.js";
import { type Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Graph } from "../../../base/order/graph.js";
import { type borrow, type mut, type uint32 } from "../../../platform/core.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { ClosureId } from "../../../core/storage/key.js";
import type { Program } from "../../rows/program.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { StorageScope, StorageUses } from "./storage.js";
import type { Context } from "./cycles.js";

import type { TypeEdge } from "../../types/type-contents.js";
import type { BodyList } from "../../rows/body-list.js";
import type { DemandIndex } from "../../rows/demand.js";
import type { Dispatch } from "./dispatch.js";

/** [lld]
 * Use one ownership test for both propagation and release paths. Keep
 * selected owned deliveries and supplied owned captures. The knowledge
 * that a supplier exists is separate from owning its implementation.
 */
export function ownedPart(
    bodies: BodyList,
    index: DemandIndex,
    dispatch: Dispatch,
    type: TypeId,
    edge: TypeEdge,
): boolean {
    design();
}

export class SelectedEnds {
    /** [lld]
     * Use the closed demand index for selected deliveries. Distinguish
     * a loan from an owned delivery. Only the latter transfers the
     * concrete value's release obligation to the interface.
     */
    constructor(context: Context, scope: StorageScope, storage: StorageUses) {
        design();
    }

    /** [lld] Apply one owned-capture test to verified suppliers and selected local suppliers. */
    captures(program: Program, closure: ClosureId): boolean {
        design();
    }

    /** [lld]
     * Only one construction, no replacement through a loan, no explicit
     * hook and no visible end among the closure's owned captures justify
     * omitting the local end. Use the same decision in the failure graph
     * and the action projection. Never apply it to another value of the type.
     */
    emptyLocal(body: uint32, slot: SlotId): boolean {
        design();
    }

    /** [lld]
     * Share the graph of owned parts across visibility, failure and
     * physical retention. Include only selected owned implementations
     * and selected owned captures at their respective hidden types.
     */
    owned(): borrow<Graph, this> {
        design();
    }

    /** [lld]
     * Suppress the implicit dynamic end only for a callable or interface
     * with known internal suppliers and no possible outside input. Keep
     * any hook on the type itself. A hook in an implementation or capture
     * contributes through its selected ownership edge alone.
     */
    closed(type: TypeId): boolean {
        design();
    }

    /** [lld]
     * A captured loan still needs an environment even when it owes no end.
     * Closing an interface never proves its physical storage unnecessary.
     */
    environmentFree(type: TypeId): boolean {
        design();
    }
    /** [lld] A closed interface has visible work exactly when a selected owner does. */
    visible(type: TypeId): boolean {
        design();
    }

    /** [lld] Spread physical retention through the same selected ownership edges. */
    spread(active: mut<Uint32Vector>): void {
        design();
    }
}
