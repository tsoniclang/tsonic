/** [lld]
 * Owns: Ordered uses of operations and cleanup actions from their operands and destinations
 * Indexes the verified operands by their recorded occurrences. The verifier owns support and duration.
 */

import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { type borrow, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { OperationId } from "../operations/operation.js";
import type { PlaceId } from "../storage/place.js";
import type { Slot } from "../storage/slot.js";
import type { ExpressionRef, Occurrence, Point } from "./structure.js";
import type { Body } from "./body.js";
import { type ActionId, type Work } from "./release.js";
import { type Facts, type Recipient, type Subject, type Use, type UseAction, type Verified } from "./verified.js";

export class OperandUse implements ImplicitlyCopyable {
    readonly action: UseAction;
    readonly subject: Subject;
    readonly recipient: Recipient;
    readonly access: PassingMode;

    constructor(action: UseAction, subject: Subject, recipient: Recipient, access: PassingMode) {
        design();
    }
}

export function orderedUses(body: Body, id: OperationId): List<OperandUse> {
    design();
}

export function endUses(place: PlaceId): List<OperandUse> {
    design();
}

export function endType(body: Body, facts: Facts, work: Work): TypeId | null {
    design();
}

export function orderedActionUses(body: Body, facts: Facts, id: ActionId): List<OperandUse> {
    design();
}

/** [lld]
 * A temporary index for one closed body. Invert Link by occurrence, phase and
 * ordinal. Bind child roles in evaluation order to the ordered operand uses at
 * their take points. Keep ids into existing proof rows. Discard the index after
 * checking or binding a body. No source position or slot name identifies a use.
 */
export class PointUses {
    /** [lld]
     * False on a foreign owner, bad family, missing point, repeated or gapped
     * ordinal, incompatible operand, or conflicting child assignment. Check
     * bounds against proof and structure sizes before indexing or allocating.
     */
    readonly valid: boolean;

    /** [lld] Build only from the structure and evidence of this verification. */
    constructor(code: Verified) {
        design();
    }

    /** [lld]
     * Return the unique owner of this operand after checking the complete
     * child forest. Every expression chain must terminate in a statement.
     * A call binds callee, receiver and inputs to the invoked operation at
     * its named invoke point, preserving the separate semantic handoff.
     */
    parent(child: ExpressionRef): Occurrence {
        design();
    }

    /** [lld] A phase without an operation has count zero and retains its point. */
    count(point: Point): uint32 {
        design();
    }

    /** [lld] Return the linked operation at a checked ordinal below count. */
    operation(point: Point, position: uint32): OperationId {
        design();
    }

    /** [lld]
     * The actual takes of one child, including distinct consuming arms.
     * At a common handoff, partition by receiver, argument and element order.
     * Equal operands still have separate uses. A copied input can arrive
     * as a read loan only through the recorded acquisition of its own
     * value before handoff. Trace the whole temporary through widening
     * or literal storage to its child. The same producer check applies
     * to a read consumed through a whole temporary place. The copy must
     * belong to that exact child and read its declared root. Follow only
     * reached producers, in phase order within an occurrence.
     * A joined result has one owner when all its incoming writes install
     * the result of that conditional, short circuit or coalescence. No
     * other producer or loan for change may supply it. Index these
     * owners once per body. Reject projected intermediates and crossed
     * producers even for equal types. Do not invent a use for a
     * skipped arm, a bare selection or a literal with no consuming operation.
     * A pattern check consumes only its limit child. An indexed access
     * consumes its selector. The other bound operand is proof evidence.
     * An Update has one right child. The left operand must be the saved
     * observation of the selected place. At a list construction installation
     * match the loan of the receiver and any reserve count separately from
     * the written child, which supplies the final input of push or append.
     */
    takes(child: ExpressionRef): borrow<IdList<Use>, this> {
        design();
    }

    /** [lld]
     * First observation on this occurrence, or selection for a place alone.
     * Follow the recorded input through each conversion. At a join keep only
     * a common observation, otherwise use the explicit joined value.
     */
    observed(child: ExpressionRef): Point {
        design();
    }

    /** [lld]
     * Preserve the selected place before a load or conversion. Null denotes
     * a produced value without one common source place.
     */
    place(child: ExpressionRef): PlaceId | null {
        design();
    }

    /** [lld]
     * Carry the original root, saved indices, supporting owners and intervening
     * conversion results forward to this use. Include required parent loans
     * and their selectors. A join retains dependencies of every incoming arm
     * even when the common place is lost. Stop at a replaced definition.
     */
    supporting(use: Id<Use>): borrow<IdList<Slot>, this> {
        design();
    }
}
