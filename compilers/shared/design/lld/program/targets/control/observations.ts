/** [lld]
 * When translating a payload path for a place or support, record the same
 * step in the retained template prefix. A later step has no such identity.
 * Verifier-only slots appended after substitution have no original position. They require identical closed types.
 * Attach the original type at the slot to home mapping, including compiler temporaries.
 * Bind the values and storage of a single closed body in its selected domain.
 * Build one slot producer index for use binding, access, homes and later observations.
 * The working indices die when publication finishes.
 */

import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { BodyNames } from "../selection/suggestions.js";
import type { Homes } from "./homes.js";
import { design } from "../../../design.js";
import type { KernelLinks } from "../selection/kernel-links.js";
import type { StorageUses } from "../selection/storage.js";
import type { Child } from "../../../core/bodies/links.js";
import type { Frame, Install } from "../../../core/bodies/release.js";
import type { BindingRef, BodyStamp, ExpressionRef, Point } from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { ConstantId } from "../../../core/storage/constant.js";
import type { PlaceId } from "../../../core/storage/place.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { borrow, origins, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Program } from "../../rows/program.js";
import type { Facts } from "../selection/facts.js";
import type { Binding, Domain, InputHome } from "./bodies.js";
import type { ItemDelivery, Location, MeasuredLength, Resumption, Use } from "./events.js";

/** [lld]
 * Establish transfer and home requirements before publishing any child access.
 * Carry outstanding observations forward over the checked paths. At a write,
 * move, call, end or pause, save a value at its observation if delaying the read
 * can change its value, rights or fault. At a join intersect permissions and
 * preserve all required owners. A back edge enters with the next iteration's
 * bindings. Never retain an observation from a previous activation.
 */
export class Observations {
    /** [lld] The closed types, locations and signatures used by this selection. */
    readonly program: borrow<Program, program>;
    /** [lld] Use the final demand, dispatch, loan, failure and end answers. */
    readonly selected: borrow<Facts, selected>;
    /** [lld] BodyList number shared by the host and device selections. */
    readonly number: uint32;
    /** [lld] Host number including bound helpers, or dense SelectedKernels.devices position on Device. */
    readonly selectedNumber: uint32;
    /** [lld] Use only the supplier and permission decisions of this domain. */
    readonly domain: Domain;
    /** [lld] Stamp every published reference with this fresh selection owner. */
    readonly owner: BodyStamp;
    /** [lld] Borrow the verified body addressed by number. */
    readonly code: borrow<Verified, program>;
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
    constructor(program: Program, selected: Facts, selectedNumber: uint32, domain: Domain, owner: BodyStamp) {
        design();
    }

    /** [lld] Use the same selected access as the operand at this expression. */
    copied(ref: ExpressionRef): boolean {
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
    installSource(row: Install): BindingRef | ConstantId | null {
        design();
    }

    /** [lld] Before publication require a supplier for every binding used by an end or an installation,
     * including the replacement operand, destination and saved selectors. A slot number alone proves
     * no supply. Recognize entry inputs and captures, each Declare binding including unnamed
     * storage introduced by lowering, explicit structural and protocol
     * deliveries, and saves at the producing operand. A spread supplies every destination of
     * its Unpack before later fields replace any members. A separate selected installation of a
     * whole binding supplies its destination. A first write folded into completion has no such
     * delivery. Save its expression result when cleanup needs it, including a shared result
     * initialized by alternative arms. A projected write needs the existing base. Pending return and constructor
     * results have their dedicated result home. Report the first unresolved binding.
     */
    missingSupply(inputs: List<InputHome>): BindingRef | null {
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
     * Publish the verified old copy of an update across a pause or an
     * intervening effect. A direct computation consumes it at observation.
     */
    updateSave(old: Point, compute: Point, saved: BindingRef | null): BindingRef | null {
        design();
    }

    /** [lld]
     * Resolve access once per incoming edge from PointUses. SelectOnly performs
     * no load. Publish the validated Child.convert in this selected owner.
     * Keep the original observation, place and supports through conversion.
     * Neither an input save nor the later handoff identifies its conversion.
     * Respect a verified take, loan, move or copy. Without a separate
     * take, a fresh owned result, including delivery on resumption, transfers
     * by MoveValue when the closed type has no implicit copy. A place read
     * needs proof of its access. Include transfers at acquisition before
     * observation. The load of a place determines the access to its
     * source. A take of a later result slot, including a return, does
     * not transfer the original place. A verified read of a noncopyable
     * value lends its right.
     * Publish a move from a place only for an owned source with a
     * verified consuming use at its own move. The use must discharge
     * that value. Reject a module constant, loan, retained source or
     * mismatched take as missing access. A last use alone grants no move.
     * An owned field may be consumed without consuming its siblings.
     * After decomposition, require the first source binding, layout
     * position and consumed field slot to match the same Unpack.
     * Preserve the matched access operation's Acquire point for the
     * published Read or Projection. A destructive load clears its guard
     * there, even if the later observation carries no entry. A move
     * from an already unpacked part does not repeat the unpack.
     * Never infer a copy from missing evidence.
     * Publish a predicate's handoff at the parent's acceptance of its
     * truth value. Complete that transfer, including the evaluation
     * scope's ends, before following the separate decision when present.
     * Save only the value or selectors required at the observation.
     * A direct Read of a retained binding consumes the value already
     * in that home. Never save that same binding again on its incoming
     * edge, even when later operands have effects. A new load into a
     * distinct slot still needs the interval proof.
     * Use the operation that actually consumes the observed result.
     * A parent may read a whole temporary before its handoff phase,
     * without a separate take. Match that read to the unique producer
     * in the child. Apply the same interval test to reads and takes,
     * including every earlier operand. Use requiresSave for the interval.
     * For a single direct use in the same evaluation, publish a null
     * save if child order and evaluation count are unchanged and no
     * address, selector, supporting right, guard, end or suspension
     * needs that home. Use directRights to distinguish support for a
     * single read loan from a competing right on its temporary. Keep
     * the support on the operand. Account for failure as well as success. A last
     * use alone does not establish any of these conditions.
     * In left() + right() the left result may stay in its operand
     * position even when right calls a function. Keep the home if
     * failure of right must end that result. Never postpone left.
     * For an operand held across a later suspension, name its live
     * temporary in Use.save at observation, including a resumed value
     * in a text join or a group of initial elements. Once installed,
     * retain the aggregate itself when only the aggregate remains live.
     * For a joined value held across a later operand's suspension,
     * name the common result slot in Use.save at observation. Keep
     * the supporting roots of all arms alive as required. Those roots
     * do not identify which value or loan reached the join.
     * When the child creates an owned temporary and lends that whole
     * value, name the newly filled backing as its save. Omit that name
     * when both owned arms now lend their selected places through the
     * consumer, or for one immediate, unconverted scalar read proved by Homes,
     * without a selected base, separation, deferred activation or later
     * saved operand. Preserve support, whole backing and activation.
     * For an interface delivery the referent of the child's selected place can be the newly
     * filled home even when the delivery changes its view. Preserve the actual root there.
     * Publish sourceUnchanged for a CopyValue delivered by one
     * temporary read loan to a synchronous call. Require localInput,
     * no later retention, and stableRead up to and including the handoff.
     * Consult Homes.delayed at the original acquisition. Suppress the proof
     * if any obligation still requires a save.
     * When the parent widens a child before lending it, use the verified
     * whole backing of that argument at the conversion, never a sibling
     * or the newly issued loan. A loan of an existing place introduces no such save.
     * A result needed by cleanup or an independent replacement step needs storage even when discarded or handed
     * off immediately. If no structural delivery supplies it, save the actual temporary filled
     * by its producer at observation. For a discarded result, use the
     * point that fills this home on success, before following any
     * cleanup on its completion. No installation occurs on failure.
     * Evaluate discards its value. A Prefix discards each effect and
     * passes the use of its result through to the enclosing consumer.
     * The role in the parent decides this, independently of the presence
     * of an Observe phase or a cleanup entry. Keep a consumed value's
     * distinct observation. An operand may finish a computation
     * after its first observation. Name the unique result that reaches
     * the installation. Do not save a constructor's own receiver a second time.
     * A computed address selected through one or more projections
     * needs its original result when the verified location is rooted
     * there. Save that root at its producer, once. Use it unchanged
     * for the selection, the displaced value's end and installation.
     * Require supplies for those same selected destinations and their
     * selectors, after resolving any private change loan through PointUses.
     * SelectOnly does not fetch the contents of that location. The
     * first argument remains owned across a failing sibling until handoff.
     * Count the direct non-write consumers of each slot once for switch
     * subjects and read arguments, apart from transitive support demands.
     * For read arguments follow the delivered loan back through widening to
     * the original observation. Check stability through the whole call,
     * including mutable inputs of that same call.
     * A switch uses its observed binding directly only when directSubjects
     * proves stability and accounts for all consumers. Keep the predicates
     * valid independently of native label support. Otherwise save once in
     * the destination of the acquisition write. A retaining type test always
     * preserves its acquisition for later reads. For a cursor traversal the
     * same acquisition rule saves the iterator result in the binding
     * borrowed by each advance, separately from its iterable backing.
     * At each cursor request, save the owned result of next in the
     * destination of the request write. This is the supplier for cleanup
     * of the optional result after moving out its present arm. A borrowed
     * result needs a save only if held across suspension.
     * Name the acquired source in Use.save for every owned traversal,
     * including a fresh producer, an owned list and a binding reused
     * directly. Preserve an already held owner in place without a
     * second move. Save the stable view of a borrowed source when a
     * later request needs it across suspension.
     * An element selector and the index input of an insertion save the
     * checked index binding at observation. Reuse that value through
     * intervening effects and the access. Constants need no binding.
     * Resolve activation at observation, deferred until the named child or
     * jointly at call handoff using the verified jointActivation proof. An
     * absent permission preserves the original grant and required saves.
     *
     * A transferred occupant with no supporting loan has its last use at
     * acquisition even if a new occupant is installed before a back edge.
     * A lend chosen for a value input publishes the read convention.
     * Compute last from all reachable continuations, including later loop
     * visits, dependent conversions, cleanup and resumes. Count reached
     * observations of PointUses.supporting in the existing per-binding
     * state, including selectors and backing. Never discount a verified
     * use because a writer could erase it. A sole demand is insufficient
     * with a surviving dependency or repeatable use. Keep intervals private. For a return, bind support for each result part and every
     * possible original backing at that return. Preserve the stronger direct
     * wholeBacking permission only when verified for the delivered type.
     * Selecting a projection can take no separate loan from its computed
     * base. When the base use saves a loan and has no support of its own,
     * publish the saved loan's whole-slot rights on that use. Include each
     * possible backing with its path and access. Exclude rights of nested
     * parts and preserve explicit use evidence. This identifies support
     * without granting a last use or a wholeBacking substitution.
     * Take reborrow from the verified support. For id(r.left).parsed
     * and id(r.right).parsed the owner r alone proves only a lifetime.
     * Preserve the saved call result in both cases. Neither loan can be
     * recreated from r alone.
     * For a lent literal query LoanLifetimes on the checked slots supplying
     * this operand. Require lasting backing if any loan leaves this step or
     * no local lifetime can be established. Do not group by literal value.
     * Mark the operand of Evaluate and each Prefix effect discarded.
     * A Prefix result inherits its parent's disposition. Use this same
     * decision for the observation point of a saved discarded result.
     * Every other operand supplies a value, even when its parent is discarded.
     */
    use(child: Child): Use {
        design();
    }

    /** [lld]
     * Apply the ordinary use decision. If a later strict operand has a
     * saved observation, also preserve earlier effects and failures at
     * their observations using beforeSavedOperand. Leave the actual
     * handoff, activation, support and access unchanged. Stability of
     * storage cannot postpone a call or a bounds check while computing
     * the value. An ordering save takes precedence over sourceUnchanged.
     * If the required save lacks a verified home, stop publication.
     * The called signature gives the convention of an input.
     */
    ordered(child: Child, savedLater: boolean, formal: PassingMode | null): Use | null {
        design();
    }

    /** [lld]
     * At the recorded delivery bind the verified item access separately from the source use.
     * Prove stability over the entire active traversal, including back edges, writes through
     * aliases, selected calls, intervening ends and suspension. A change to the collection
     * or its elements precludes this permission. Advancing a separate cursor is not a write
     * to the collection. Traverse the selected loan flow in both directions,
     * without recomputing aliases. Withhold permission on uncertainty. Reject missing item evidence.
     */
    item(deliver: Point): ItemDelivery {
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
