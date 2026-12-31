/** [lld]
 * Owns: Prove access, backing, stable reads and joint activation from checked operations
 * Excludes: Moving a grant or promising a native address
 */

import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import { type Fillers } from "../../../core/bodies/fillers.js";
import type { List } from "../../../platform/list.js";
import type { ActionId, Support } from "../../../core/bodies/release.js";
import type { Transfers } from "../selection/transfers.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { Use, Verified } from "../../../core/bodies/verified.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { Block } from "../../../core/storage/block.js";
import { type PlaceId } from "../../../core/storage/place.js";
import { type uint32 } from "../../../platform/core.js";

import type { Outline } from "../../rows/outline.js";
import type { Program } from "../../rows/program.js";
import type { Child } from "../../../core/bodies/links.js";
import type { Facts } from "../selection/facts.js";
import type { Access, Separation } from "./events.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";

/** [lld]
 * Publish a proved read of both installations as one conditional loan.
 * Establish the access of a child from its own acquisition and operand
 * uses. Take the named point when present and the observation otherwise.
 * For the base of a transferring view check the operation at the
 * operand's take. A destructive load must consume the place there.
 * Distinguish passing a result from consuming its source. Follow
 * a retained take through its exact binding or unpacked field only.
 * If handoff takes a widened slot, follow its source only when the
 * unique maker is the Widen at this child's own conversion point.
 * Obtain the access of each implicit acquisition from Transfers.
 * Return null on missing evidence. Observations publishes the answer.
 */
export function modeOf(
    program: Program,
    transfers: Transfers,
    points: PointUses,
    makers: Fillers,
    child: Child,
): Access | null {
    design();
}

/** [lld]
 * Check the collection behind a traversal in both directions of the
 * selected loan flow. For a separate cursor use the checked receiver
 * of the cursor call. Withhold the answer on an ambiguous receiver.
 */
export function unchangedSource(
    code: Verified,
    points: PointUses,
    selected: Facts,
    number: uint32,
    source: Child,
): boolean {
    design();
}

/** [lld]
 * For an element request use the nearest verified loop around the advance.
 * Limit the change query to that loop only for a direct read of a local
 * owner whose storage does not escape or suspend. Keep the bidirectional
 * loan walk including aliases, callees and cleanup. With no local proof
 * keep the whole-program test.
 */
export function unchangedElements(
    code: Verified,
    outline: Outline,
    selected: Facts,
    number: uint32,
    request: OperationId,
): boolean {
    design();
}

/** [lld] Root storage of a released place, remaining collection or displaced result. The same root
 * determines the demand for storage at observation and the location named by the end.
 */
export function endedSlot(code: Verified, id: ActionId): SlotId | null {
    design();
}

/** [lld]
 * Require only direct field selections from first to the end of the checked
 * path. A module constant starts at zero. An arm proof starts after the arm.
 */
export function plainFields(code: Verified, place: PlaceId, first: uint32): boolean {
    design();
}

/** [lld]
 * Index each unique temporary loan of an implicit copy at its sole read call.
 * Record the one-based operation only after proving stability and no retention.
 * Share this interval with transfer selection and publication. It grants no move.
 */
export function readHandoffs(
    code: Verified,
    outline: Outline,
    points: PointUses,
    makers: Fillers,
    counts: Uint32Vector,
): Uint32Vector | null {
    design();
}

/** [lld] Follow a sole read loan and its widening conversions to the copied source, never through a named slot. */
export function borrowedCopy(
    code: Verified,
    makers: Fillers,
    counts: Uint32Vector,
    maker: OperationId,
): OperationId | null {
    design();
}

export function wholeBacking(code: Verified, use: Use): PlaceId | null {
    design();
}

export function stableArm(code: Verified, block: Block, first: uint32, last: uint32): boolean {
    design();
}

export function jointActivation(
    code: Verified,
    fillers: Fillers,
    call: OperationId,
    left: uint32,
    right: uint32,
): boolean {
    design();
}

/** [lld]
 * Index the place of a direct switch subject by its expression and the
 * key reads that use it. Zero means keep the acquisition, otherwise the
 * entry is the original place number plus one. Allow a whole binding
 * read, including through its input loan, when all possible tests are
 * effect-free constant equalities without guards. Verify that each test
 * reads that exact acquisition and that no other use requires it. No
 * selector, repeatable computation, intervening change or suspension may
 * be introduced. A previously materialized value stays in its own home.
 */
export function directSubjects(code: Verified, points: PointUses, counts: Uint32Vector): Uint32Vector {
    design();
}

/** [lld]
 * A read has its own stability proof. For another strict value operand
 * check for a reachable call or failure, including nested children.
 */
export function observationEffect(code: Verified, points: PointUses, ref: ExpressionRef): boolean {
    design();
}

/** [lld]
 * Find a temporary of the result type filled at the verified observation.
 * A choice can observe before its arms install. Use the common slot from
 * choiceSource at the result type. Never infer a result from one arm or
 * synthesize a slot. Report absence when no checked result is available.
 */
export function beforeSavedOperand(code: Verified, points: PointUses, ref: ExpressionRef): SlotId | null {
    design();
}

/** [lld]
 * A direct operand normally has no rights or support. Permit its own
 * single, temporary read loan of a fixed place taken by a call. The
 * checked support and every recorded right must certify that same
 * grant and backing, with no parent duty, selector or retained use.
 * This keeps the loan at its original evaluation point. It permits
 * neither a later acquisition nor a change to the backing or lifetime.
 * The caller still proves one demand, one consumer, no separate home
 * and the strict evaluation interval. Preserve any computed backing.
 */
export function directRights(code: Verified, maker: OperationId, use: Use, rights: List<Support>): boolean {
    design();
}

/** [lld]
 * Decide once whether a value needs a snapshot from its maker to its
 * actual use. Apply the same test to early reads, handoffs and updates.
 * Keep a snapshot across a block boundary or suspension. Ignore unreachable
 * work. Infallible copies and borrows that preserve the observation may
 * intervene. Unpin ends only a verifier reservation and emits no work.
 * Never delay an observation across an effect, failure or value end.
 *
 * Distinguish delaying a read from evaluating a child in its original
 * position. A strict later sibling in the same evaluation does not delay
 * the earlier child when the parent takes its value directly, once and
 * in order. Prove that relation from the checked operands and their
 * actual consumers. A later saved observation is a separate evaluation.
 * Apply beforeSavedOperand in that case for early reads and handoffs alike.
 * Do not apply the strict sibling exemption to work outside those siblings,
 * a repeated or conditional use, or a value needed on a sibling's exit.
 * A later sibling may itself choose between arms. For an implicit copy
 * observed by a comparison or text join, require stableRead across every
 * reached arm before omitting the early snapshot. The earlier operand
 * itself must still be unconditional. A changing arm keeps the snapshot.
 * A single direct use does not guarantee a stable place. For a copy
 * crossing work by later siblings, require stableRead through the
 * consumer. Otherwise supply Use.save at the original observation.
 * Apply this rule to scalar and comparison inputs, interpolations and
 * calls as well as initializers of a single ArrayBuild operation.
 * Exclude separate installs and unpacking. A computed value with no source place
 * still follows ordinary strict evaluation.
 * Keep a snapshot when the order or the consumer is uncertain.
 * The caller keeps suspended homes unconditionally. Supply the point
 * index only for a single operand with no separate storage duty.
 * Without it require the ordinary uninterrupted interval.
 */
export function requiresSave(
    code: Verified,
    outline: Outline,
    maker: OperationId,
    site: OperationId,
    operands: PointUses | null,
): boolean {
    design();
}

/** [lld]
 * Map the verified read of an independent holder field to the boundary
 * point and its index among the fields at that same event. Return null
 * for an unrelated expression, including a new value of the same slot.
 * Use separationPoint for both the read and its preceding entries.
 * Count only earlier source separations at that projected phase.
 */
export function separated(code: Verified, points: PointUses, ref: ExpressionRef): Separation | null {
    design();
}

/** [lld] Locate the actual filled temporary, including a widening at the parent before handoff. */
export function producedBacking(
    code: Verified,
    points: PointUses,
    makers: Fillers,
    ref: ExpressionRef,
    slot: SlotId | null,
): SlotId | null {
    design();
}
