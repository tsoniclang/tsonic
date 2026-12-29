/** [lld]
 * Owns: Preparation of inputs, loans, moves and copies from the selected use
 * Excludes: Selection of a grant
 */

import type { Acquire, Observe, Point, ProofOnly } from "../../core/bodies/structure.js";
import { design } from "../../design.js";
import { Origin } from "../../core/storage/origin.js";
import type { PlaceId, Taken } from "../../core/storage/place.js";
import { type SlotId } from "../../core/storage/slot.js";
import { type mut } from "../../platform/core.js";
import type { NodeId } from "../../syntax/nodes/node.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { Frame } from "../frame/frame.js";

/** [lld]
 * Associate the access with its own observation and preserved place.
 * A named access borrows at Acquire. A loan used only to implement
 * another operation stays at ProofOnly, with no independent work.
 * An implicit copy call has its own handoff after any required loan.
 */
export function read(
    frame: mut<Frame>,
    node: NodeId,
    place: PlaceId,
    mode: PassingMode,
    loan: Acquire | ProofOnly,
): SlotId {
    design();
}

export function viewed(frame: mut<Frame>, node: NodeId, place: PlaceId, mode: PassingMode, view: TypeId): SlotId {
    design();
}

/** [lld]
 * Copy at the supplied Observe or lend at the point of the agreed use. The
 * caller retains that exact point when the result is an old operand.
 */
export function viewedAt(
    frame: mut<Frame>,
    node: NodeId,
    place: PlaceId,
    mode: PassingMode,
    view: TypeId,
    at: Point,
): SlotId {
    design();
}

export function explicit(frame: mut<Frame>, node: NodeId, place: PlaceId, moving: boolean): SlotId {
    design();
}

/** [lld]
 * Give a move its acquisition point and a plain copy its observation.
 * A transfer selecting a routine is lowered as a call by the expression
 * or capture forming it. Never attach an invocation to a place read.
 */
export function transfer(frame: mut<Frame>, origin: Origin, place: PlaceId, result: SlotId, moving: boolean): void {
    design();
}

/** [lld]
 * A loan of a newly produced value belongs to its observation after
 * production and before the consumer. An auxiliary loan prepared by
 * the parent stays at ProofOnly before handoff. Never issue a transfer
 * just to return a value that already has the requested access.
 */
export function deliver(
    frame: mut<Frame>,
    node: NodeId,
    value: Taken | null,
    mode: PassingMode | null,
    loan: Observe | ProofOnly,
): Taken | null {
    design();
}

export function deliverSlot(
    frame: mut<Frame>,
    node: NodeId,
    value: SlotId,
    mode: PassingMode,
    loan: Observe | ProofOnly,
): SlotId {
    design();
}
