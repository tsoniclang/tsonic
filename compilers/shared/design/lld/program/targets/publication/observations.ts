import { Members } from "./members.js";
/** [lld]
 * Give the action projection the written member answers only for a written proof.
 * When translating a payload path for a place or support, record the same
 * step in the retained template prefix. A later step has no such identity.
 * Verifier-only slots appended after substitution have no original position. They require identical closed types.
 * Attach the original type at the slot to home mapping, including compiler temporaries.
 * Bind the values and storage of a single closed body in its selected domain.
 * Build one slot producer index for use binding, access, homes and later observations. The questions about one use
 * stand beside this index: held.ts, saving.ts and operands.ts.
 * The working indices die when publication finishes.
 * Build the selected action plan once before choosing homes. Use the same plan when publishing departures.
 * The stamp for a written form selects its verified proof and joined return convention. Publish either the original declared types or the storage types of its representative. Both see the same additional failure edges.
 * A sole dereference of a read input denotes its scalar value. A field reached through it is still a projection.
 */

import type { OperationId } from "../../../core/operations/operation.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { BodyNames } from "../selection/suggestions.js";
import type { Homes } from "../control/homes.js";
import { design } from "../../../design.js";
import type { KernelLinks } from "../selection/kernel-links.js";
import type { StorageUses } from "../selection/storage.js";
import type { Target } from "../../../core/operations/call.js";
import type { Fillers } from "../../../core/bodies/fillers.js";
import type { Frame, Install, Support as ProofSupport } from "../../../core/bodies/release.js";
import type { BindingRef, BodyStamp, ExpressionRef, Point } from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { Actions } from "../control/exits.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { PlaceId } from "../../../core/storage/place.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { borrow, origins, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { TypeId } from "../../../types/rows/type-rows.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import type { Binding, Domain } from "../control/bodies.js";
import type { SymbolicLiteral, Access, Location, MeasuredLength, Resumption, Support } from "../control/events.js";

/** [lld]
 * Establish transfer and home requirements before publishing any child access.
 * Carry outstanding observations forward over the checked paths. At a write,
 * move, call, end or pause, save a value at its observation if delaying the read
 * can change its value, rights or fault. At a join intersect permissions and
 * preserve all required owners. A back edge enters with the next iteration's
 * bindings. Never retain an observation from a previous activation.
 */

/** [lld] Recognize the selected list insertion operation. */
export function insertion(target: Target): boolean {
    design();
}

/** [lld] Translate a verified support to the selected path and backing location, preserving access, reborrow and final use. */
export function translated(view: Observations, right: ProofSupport, last: boolean): Support {
    design();
}

export class Observations {
    /** [lld] Resolve each operand in the constant pool of its own proof.
     * Closed values have a program constant id. Open ones keep the checked value. */
    literal(id: ConstantId, install: Point | null): ConstantId | SymbolicLiteral {
        design();
    }

    readonly readSaves: Uint32Vector;
    readonly subjects: Uint32Vector;
    readonly makers: origins<Fillers, program>;

    /** [lld] Keep the index bindings of a place in projection order. */
    selectors(place: PlaceId | null): List<BindingRef> {
        design();
    }

    /** [lld] Translate the selected rights of the slot to supports, retaining the requested scope of the access. */
    supports(slot: SlotId, whole: boolean): List<Support> {
        design();
    }

    /** [lld] Use the selected body's owner with the supplied expression position. */
    local(id: ExpressionRef): ExpressionRef {
        design();
    }

    /** [lld] The closed types, locations and signatures used by this selection. */
    readonly program: borrow<Program, program>;
    /** [lld] Use the final demand, dispatch, loan, failure and end answers. */
    readonly selected: borrow<Facts, selected>;
    /** [lld] BodyList number shared by the host and device selections. */
    /** [lld] For publication of a written group use the declared type at the original site.
     * The selected application and generated sites retain their verified types. */
    readonly stamp: borrow<BodyStamp | Members, stamp>;
    readonly executor: boolean;
    readonly writing: boolean;
    readonly fails: boolean;

    /** [lld] Include a missing failure edge exactly at its requirement call. */
    operationFails(id: OperationId): boolean {
        design();
    }

    declaredSlot(slot: SlotId): TypeId {
        design();
    }

    declaredPlace(id: PlaceId): TypeId {
        design();
    }

    expressionType(position: uint32, closed: TypeId): TypeId {
        design();
    }

    /** [lld] Read the declared signature first. Its sequence or task is
     * distinct from the return slot inside the body. */
    resultType(closed: TypeId): TypeId {
        design();
    }

    readonly number: uint32;
    /** [lld] Host number including bound helpers, or dense SelectedKernels.devices position on Device. */
    readonly selectedNumber: uint32;
    /** [lld] Use only the supplier and permission decisions of this domain. */
    readonly domain: Domain;
    /** [lld] Stamp every published reference with this fresh selection owner. */
    readonly owner: BodyStamp;
    /** [lld] Borrow the verified body addressed by number. */
    readonly code: borrow<Verified, program>;
    readonly actions: Actions;
    /** [lld] Index that body's links once for uses, outcomes and suspension. */
    readonly names: origins<BodyNames, program | selected>;
    readonly points: PointUses;
    /** [lld] Share the indexed homes and completion owners with departures and cleanup. */
    readonly homes: Homes;
    /** [lld] Verified place positions for projections moved by transfer selection. */
    readonly movedPlaces: Uint32Vector;

    /** [lld] First expression lacking a proven access after indexing a valid body. Never publish a partial answer. */
    readonly unresolved: ExpressionRef | null;

    /** [lld] Resolve the selected number to the proof body. Index scopes, slots and last support before lending any answer. */
    constructor(program: Program, selected: Facts, selectedNumber: uint32, domain: Domain, stamp: BodyStamp | Members) {
        design();
    }

    /** [lld] Use the same selected access as the operand at this expression. */
    copied(ref: ExpressionRef): boolean {
        design();
    }

    /** [lld] The verified way in which the use takes this value. Every later question about the use starts from it. */
    action(expression: ExpressionRef): borrow<Access, this> {
        design();
    }

    /** [lld] Require a local point in the closed structure. Preserve its family and both positions. */
    point(at: Point): Point {
        design();
    }

    /** [lld]
     * Resolve the source once for both the supply check and the plan.
     * A temporary produced in this operation and taken only by this write can stay
     * implicit. This includes the exact acquisition of a child into its retained
     * home at handoff. Require a unique producer, the original consumer, no
     * independent backing or suspension and the same occurrence. The plan
     * verifies that each normal and residual installation matches that write.
     * A direct Store.value counts as part of its store only under
     * Homes.computed. Keep its source across any displaced end,
     * including the installation after that end fails.
     * Otherwise retain the source binding or constant.
     */
    installSource(row: Install): BindingRef | ConstantId | SymbolicLiteral | null {
        design();
    }

    /** [lld]
     * A bound, element and install name one selector. A direct copy from a stable whole input or local can
     * use that binding throughout its lifetime. Keep every other selector in its original slot, including
     * computed fields, changed inputs and values held across a suspension.
     */
    indexSource(index: SlotId): SlotId {
        design();
    }

    /** [lld] One binding per slot, including a home used only on an exceptional path. */
    binding(slot: SlotId): BindingRef {
        design();
    }

    /** [lld]
     * Use the same structural delivery decision as cleanup supply.
     * Retain an authored part, a required staging or value use, and an
     * individual end. An unused hole retains its position alone.
     */
    part(source: BindingRef | null): BindingRef | null {
        design();
    }

    /** [lld]
     * Return the position kept with a suspended traversal source. Use the same
     * binding in its protocol and in every resumption that retains the source.
     */
    progress(source: BindingRef | null): BindingRef | null {
        design();
    }

    /** [lld]
     * Translate the root and all steps in order. Keep the selected field of
     * each union member, constant or saved index, bounds, arm and dereference.
     * Use Member and SharedField from core/bodies/expressions for the same
     * closed alternatives as the corresponding Projection.
     */
    location(id: PlaceId): Location {
        design();
    }

    /** [lld]
     * Identify a length computed for this bound by its verified result and
     * invocation point. Use the selected base of the element or insertion.
     * An independently stored pattern count is an ordinary location.
     */
    measured(check: Point, length: PlaceId): MeasuredLength | null {
        design();
    }

    /** [lld] Resolve a read against the original binding for a proven direct switch predicate. */
    read(expression: ExpressionRef, root: BindingRef): BindingRef {
        design();
    }

    /** [lld] Use that same original place for a direct predicate. Otherwise return the checked place or null. */
    place(expression: ExpressionRef): Location | null {
        design();
    }

    /** [lld]
     * Bind list requirements and lasting backing by the original body
     * number and loan node. Apply backing even when list specialization
     * is unavailable. Never publish group or node numbers. Attach fixed
     * suppliers by selected device instance and original slot identity.
     * Emit locals in reference order, then verification homes and required
     * implicit inputs. Use real slot types and scopes. Include the selected
     * driver executor only on demand and omit an erased environment. Storage
     * begins at availability and runs through every last use, dependent end,
     * held transfer and resume. Require the same whole-replacement address
     * along a retained loan's path from the originating binding through
     * forwarded parameters and stored loans. Read the closed selection
     * result for both sides of each boundary, including indirect calls
     * and the default effects of external inputs. Read the address fact
     * independently of replacement, including the original location of
     * a scalar lent to a keyed field.
     * Read StorageUses.loans for each loan binding's own node, including
     * receivers, locals and saved results. Publish storedLoan and
     * interfaceLoan independently of capture and escape. Both are false
     * on owning bindings and the implicit executor.
     * Use occupancy evidence and exact live parts for conditional and partial.
     * Include the verified presence differences at shared finalizer entries.
     * A presence guard on the end of a whole binding proves conditional
     * occupancy even without a later replacement. Read the verified
     * release before choosing a cleanup projection. Include storage-only
     * ends. A guard on an individual part alone does not prove absence of
     * the containing binding, nor does readiness of an offered item.
     * Publish SlotState.readOnlyInput through Lifetime on the matching
     * incoming signature binding only. Leave it false on locals, entry
     * homes, captures and implicit bindings. Keep the caller's CopyValue
     * and save independent of this proof.
     * For replacesInput propagate LoanFlow.replaced to the mutable inputs
     * along selected paths preserving the whole referent, including reborrows,
     * calls, receiver dispatch and declared external writes on success or
     * failure. Stop at a proper projection. A changed content, a fresh local
     * or replacement of a loan handle cannot establish this obligation.
     * Include whole writes through temporary loans when deciding whether
     * an owned binding permits replacement. A moved capture owns its own
     * binding. A write to it grants no permission on the enclosing one.
     * Publish a whole move out of an owned capture on that capture's
     * storage alone, and only when the closure is reusable. A once
     * call consumes its environment. Use the closed callable type,
     * never the number of calls made by this selection. No path join
     * or suspension is required for the temporary absence. Keep
     * conditional and partial independent.
     * Use selected capture edges and reaching writes to distinguish capture,
     * later mutation and escape. Require a shared cell when distinct aliases
     * must observe the same writes. Read frame membership from LoanLifetimes
     * and retain traversal positions with their suspended sources.
     * Each scalar position is a mutable uint32 in its source scope. Follow the
     * identity of a lent item through saved loans, returned loans, captures,
     * identity comparisons and reborrows. A copied value alone exposes no address.
     */
    bindings(storage: StorageUses, kernels: KernelLinks): List<Binding> {
        design();
    }

    /** [lld]
     * Translate the live places, indices, backing loans, partial owners,
     * outstanding task or request, held offer and delivery kinds of this frame.
     * The context is the position in the corresponding event's Outcomes.
     */
    resumption(frame: Frame, context: uint32): Resumption {
        design();
    }
}
