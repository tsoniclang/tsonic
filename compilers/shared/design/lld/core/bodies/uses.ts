/** [lld]
 * Owns: Ordered uses of operations and cleanup actions from their operands and destinations
 * Expose occurrence equality and coalescence observations to assembly and publication here.
 * Index phases before attaching statement and expression children. Bind their uses in consumers.
 * The verifier owns support and duration.
 */

export { observedPresence } from "./operands.js";

import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { type owned, type borrow, type ImplicitlyCopyable, type uint32 } from "../../platform/core.js";
import { type List } from "../../platform/list.js";
import { type PassingMode, type TypeId } from "../../types/rows/type-rows.js";
import type { OperationId } from "../operations/operation.js";
import type { PlaceId } from "../storage/place.js";
import type { Slot } from "../storage/slot.js";
import type { ExpressionRef, Occurrence, Point } from "./structure.js";
import type { Child } from "./links.js";
import type { Body } from "./body.js";
import { type ActionId, type Work } from "./release.js";
import { type Facts, type Recipient, type Subject, type Use, type UseAction, type Verified } from "./verified.js";
import type { Fillers } from "./fillers.js";

export class OperandUse implements ImplicitlyCopyable {
    readonly action: UseAction;
    readonly subject: Subject;
    readonly recipient: Recipient;
    readonly access: PassingMode;

    constructor(action: UseAction, subject: Subject, recipient: owned<Recipient>, access: PassingMode) {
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
 * ordinal. Bind children in evaluation order to the operation consuming
 * them. Preserve each child's own handoff when one operation consumes
 * several children. Keep ids into existing proof rows. Discard the index after
 * checking or binding a body. No source position or slot name identifies a use.
 */
export class PointUses {
    /** [lld]
     * False on a foreign owner, bad family, missing point, repeated or gapped
     * ordinal, incompatible operand, or conflicting child assignment. Check
     * bounds against proof and structure sizes before indexing or allocating.
     * Require Read.acquire and Projection.acquire to match the unique
     * acquisition of that occurrence, with its owner, family and phase.
     * Only an acquisition of the access itself counts. For an element
     * exclude the length probe before the bound check. Exclude loans
     * of the already acquired temporary on delivery. Reject a missing,
     * foreign, duplicate or unbacked acquisition before selecting any use.
     * Require the present acquisition of Coalesce on the join itself.
     * Validate each Child.convert against the exact preparation of its
     * operand. Follow the verified source through any loan or save and
     * the result of a Prefix. Distinct inputs at one handoff cannot
     * share a conversion. Reject a missing, repeated, unrelated or
     * foreign conversion, even for equal values. A Widen reduced to a
     * write retains the corresponding Install at that input.
     * Account for each Acquire at its operation or at the original take
     * of an operand, even when its proof use is at a later phase.
     * When a statement saves a predicate across its evaluation scope,
     * require its take to name the exact installation that supplies the
     * decision. A direct predicate transfers at the decision itself.
     */
    readonly valid: boolean;

    /** [lld] Build only from the structure and evidence of this verification. */
    /** [lld] Use the same body’s slot producers for operand binding and for the consumer of these uses. */
    constructor(code: Verified, makers: Fillers) {
        design();
    }

    /** [lld]
     * Return the unique owner of this operand after checking the complete
     * child forest. Every expression chain must terminate in a statement.
     * A call binds callee, receiver and inputs to the invoked operation at
     * its named invoke point, preserving the separate semantic handoff.
     * Before that mapping require the callee, receiver and arguments to
     * transfer at the owning call's exact Handoff. It must precede that
     * call's Invoke. Bind a wait's task to the Await at its suspend point,
     * preserving the earlier acquisition. Validate these links in the common index used by
     * verification and publication, including a call with no arguments.
     */
    parent(child: ExpressionRef): Occurrence {
        design();
    }

    /** [lld]
     * Return the one incoming edge recorded while validating parentage. Its
     * take may belong to the expression itself. Keep the original mode and
     * observation distinct from the proof operation that consumes the result.
     */
    edge(child: ExpressionRef): Child {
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
     * Equal operands still have separate uses. A temporary supplied by one
     * argument cannot satisfy a sibling's take, even at the same handoff.
     * Check the direct producer against the child at that ordinal. Give OperandSources the
     * unique parent and child to check each use. Do not invent a use for a
     * skipped arm, a bare selection or a literal with no consuming operation.
     * A pattern check consumes only its limit child. An indexed access
     * consumes its selector. The other bound operand is proof evidence.
     * An Update has one right child. The left operand must be the saved
     * observation of the selected place. A Scalar whose left child was
     * already consumed at that observation must use that exact copy result
     * in its computation with the right child. Match operator, domain and
     * policy before attributing just the right operand to this phase.
     * Bind each reached Join to every part of its Interpolate in order,
     * including a Join formed by specialization. Bind ArrayBuild to
     * exactly the leading initializers of its Construct receiver, up to
     * but excluding the first range. Require one common installation and
     * handoff at that ArrayBuild. A range and all later items keep their own
     * consumers. At record completion bind the separate writes to their
     * respective children, including fields acquired from a spread.
     * At a list construction installation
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
     * a produced value without one common source place. Store and Update
     * require the statement's exact selected destination on the place
     * child alone. Check each old observation and installation against
     * that selection when present. Preserve it even if the right operand
     * never returns and there is no write.
     * A Store.previous observation prepares the retained operand. Its
     * load does not supply a place to the expression computing the new
     * value, even when the observation belongs to that expression.
     * For an update through a temporary change
     * loan, select its original place including the saved indices. Require
     * the observation and installation to use that same loan. Keep the
     * acquired place of a mutable argument through handoff.
     */
    place(child: ExpressionRef): PlaceId | null {
        design();
    }

    /** [lld]
     * Resolve a checked write through a private change loan to the
     * original selection, with its stable indices. Only the exact
     * dereference validated for that store can be replaced. Return
     * every other place unchanged.
     */
    destination(place: PlaceId): PlaceId {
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

    /** [lld]
     * The number of supporting slots, from the first, that hold the used
     * storage or a loan of it. The rest select a part, such as the index of
     * an element, or supply such a selector. A change through this use leaves
     * the selectors unchanged.
     */
    addressed(use: Id<Use>): uint32 {
        design();
    }
}
