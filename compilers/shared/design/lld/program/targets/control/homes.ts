/** [lld]
 * The home carries its original type when its slot corresponds to a template slot.
 * For a local initialized by implicit text or value copies, follow the
 * verified demand through temporary reads. Retain the source only for
 * ordinary fields of value types and observing consumers, including text
 * joins. Check the actual input against all result origins. A synchronous
 * read can copy its value without retaining the caller's address.
 * An independent scalar projected from a value has its own life. Keep
 * the stronger input proof separate. An implicit copy that initializes another
 * eligible constant observes its source at the write. Continue checking the
 * dependent reads and all other stores. Exclude transferred roots, shared
 * indirection, short-lived producers and undocumented lifetime extensions.
 * Publish permission at the declaration only. This is not an input fact.
 * Owns: Binding homes, slot state, traversal counters and cleanup storage for one selected body.
 * Compute requirements from verified operations, supports, releases and frames once.
 * Distinguish proof slots from actual producers. Preserve the slot identities used by cleanup.
 * Use the selected action plan for both the lifetime and the end of a temporary. A storage-only end cannot extend an otherwise immediate operand. Count every semantic end and every dependent loan. Keep independent installation, suspension and partial storage requirements.
 * Excludes: Choosing expression access or a native layout.
 */

import type { TypeId } from "../../../types/rows/type-rows.js";
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Fillers } from "../../../core/bodies/fillers.js";
import type { Support } from "../../../core/bodies/release.js";
import type { DeviceSupplier } from "../selection/demand.js";
import type { Suggestion } from "../selection/suggestions.js";
import type { DelayedReads, Transfers } from "../selection/transfers.js";
import type { Call } from "../../../core/operations/call.js";
import type { Input } from "../../../core/storage/signature.js";
import type { Id } from "../../../base/identity/id.js";
import type { Verified, Use } from "../../../core/bodies/verified.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { BindingRef, BodyStamp, ScopeRef, StatementRef } from "../../../core/bodies/structure.js";
import type { Program, SourceSite } from "../../rows/program.js";

import type { Slot, SlotId } from "../../../core/storage/slot.js";
import type { borrow, ImplicitlyCopyable, mut, uint32 } from "../../../platform/core.js";
import type { List } from "../../../platform/list.js";
import type { Facts } from "../selection/facts.js";
import type { Outline } from "../../rows/outline.js";
import type { Actions, Initializations } from "./exits.js";

/** [lld] Source identity and lexical home of this binding. */
export class DeclarationSite implements ImplicitlyCopyable {
    /** [lld] Carry the checked lending permission into the binding. */
    declared: TypeId | null;
    lendInitial: boolean;
    /** [lld] Supply `Binding.site` at construction. */
    readonly site: SourceSite;
    /** [lld] Supply `Binding.declaration` at construction. */
    readonly declaration: StatementRef | null;
    temporary: boolean;
    /** [lld] Supply the source name or the suggestion for unnamed storage. */
    readonly name: string | Suggestion;
    /** [lld] Supply `Binding.scope` at construction. */
    readonly scope: ScopeRef;
    /** [lld] Supply the fixed device binding before any call is visited. */
    readonly supplier: DeviceSupplier | null;
    constructor(
        site: SourceSite,
        declaration: StatementRef | null,
        name: string | Suggestion,
        scope: ScopeRef,
        supplier: DeviceSupplier | null,
    ) {
        design();
    }
}

/** [lld]
 * One row per verified slot. Combine selected loan writes with captures,
 * conditional presence, live parts, use counts and support across pauses.
 * Each dependent selector or backing is also a demand. Keep the rights
 * at their source slot. Also attach the whole loan rights of a verified
 * transfer to its local destination. A choice between two loans supplies
 * both alternatives even when the destination is never read. Exclude
 * transfers into parts, owned values and rights for nested parts.
 * Mark the backing of a result as escaping.
 */
export class SlotState {
    /** [lld]
     * A closure holds a loan of the binding. Owned capture inputs count
     * their read or move at acquisition and do not share the source.
     * A later owned capture cannot erase another closure's loan.
     */
    captured: boolean;
    changed: boolean;
    conditional: boolean;
    partial: boolean;
    /** [lld]
     * Mark an owned CaptureSlot on a verified consuming Take of its
     * whole occupant. Include both a direct slot and its unprojected
     * place. Exclude reads, loans, writes, cleanup and proper parts.
     */
    takesWholeCapture: boolean;
    /** [lld]
     * Prove read-only use of an incoming receiver or parameter during
     * the existing walk of reachable verified uses. Include projections,
     * supporting loans, entry transfers, failure and cleanup. Allow plain
     * reads and comparisons of their values. A detached scalar field
     * copy is a read even when the scalar is returned. Do not treat
     * a loan, a whole input copy or a non-scalar part as detached.
     * Follow a unique temporary read loan or implicit copy through its
     * dependent uses. A synchronous direct call observes the value only
     * at a proved read formal, with no retained loan or borrowed result.
     * Use completed callee proofs once. Never assume a recursive proof.
     * A write to any part, a move, a stored or returned input, capture,
     * address identity or transfer to an unproved consumer rules out
     * the proof. A separate owned entry home does not establish read-only
     * use. Do not infer the answer from the passing mode or absence of
     * whole replacement.
     */
    readOnlyInput: boolean;
    /** [lld] All candidate source place indices. Reject the whole list on any incompatible demand or ineligible owner. */
    initialLoan: Uint32Vector | null;
    /** [lld] An explicit owning use can take the root away before a dependent read. */
    consumed: boolean;
    suspended: boolean;
    advance: SlotId | null;
    escapes: boolean;
    /** [lld] No write after the declaration, conflicting mutable use or change through a supporting loan. A declaration installs the first value. */
    stable: boolean;
    /** [lld] The slot has one value: the one of the input or capture, or the one of its only filling operation (`Fillers`). */
    sole: boolean;
    written: boolean;
    rights: List<Support>;
    demands: uint32;
    backing: boolean;

    constructor() {
        design();
    }

    /** [lld]
     * Require one demand with no backing duty, conditional presence,
     * partial use, capture, escape or suspension. For a separate store
     * require no rights as well. For an operand require directRights.
     * These conditions only admit the interval and consumer proof.
     */
    singleDemand(): boolean {
        design();
    }
}

/** [lld] Preserve the order of structure bindings followed by proof-only slots. */
/** [lld] Preserve the body number for selected facts and the proof chosen for publication
 * together. Look up homes and observations on this proof, including for a written form. */
export class PublishedProof {
    readonly number: uint32;
    readonly code: borrow<Verified, code>;

    readonly actions: borrow<Actions, actions>;

    constructor(number: uint32, code: Verified, actions: Actions) {
        design();
    }
}

/** [lld] Map a verified slot to one plus its published binding position. Start with
 * declared bindings in source order, then append the remaining slots in slot order.
 * Use this same order for publication and correspondence between proofs. */
export function homePositions(code: Verified): Uint32Vector {
    design();
}

export class Homes {
    /** [lld] Both kinds of extended read are known before a move can be selected. */
    readonly delayed: DelayedReads;
    /** [lld] Proof slot of each non-synthetic binding. */
    readonly slots: Uint32Vector;
    /** [lld] One-based scope reference for each proof scope. */
    readonly scopes: Uint32Vector;
    /** [lld] Direct completion ownership shared by departures and cleanup. */
    readonly initial: Initializations;
    /** [lld] Number of verified value uses of each slot, excluding puts. */
    consumers(): borrow<Uint32Vector, this> {
        design();
    }
    /** [lld] One operation order for cleanup supplies, reads, handoffs and updates. */
    readonly outline: Outline;

    /** [lld]
     * Obtain the verified body by number from this selection and use
     * the program's closed types to distinguish detached scalar reads.
     * Index scope and slot identities once, rejecting duplicate locals.
     * Close frame requirements before deciding which installs may use a computed value.
     * For each suspended traversal retain its checked element index or lowered scalar
     * counter, marking that counter suspended and written before testing any supply.
     */
    constructor(program: Program, selected: Facts, proof: PublishedProof, points: PointUses, makers: Fillers) {
        design();
    }

    /** [lld]
     * Require a unique use of each supporting slot outside repeated
     * activations, with no pending right, escape or suspended reference.
     */
    lastSupport(code: Verified, points: PointUses, key: Id<Use>): boolean {
        design();
    }

    /** [lld] The binding may borrow its initializer. Transfer selection preserves this right. */
    lendInitial(slot: SlotId): boolean {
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
     * For Store.value also admit the exact child of an unconditional
     * store with no previous operand. Its only consumer must be the
     * checked write. Prove the interval from the maker to that write.
     * When both arms supply the very same temporary, use the completed
     * choice for this interval. The test owns its decision and the choice
     * owns the two writes. Compare phases only within one occurrence.
     * Keep both arm writes and their cleanup points. A choice does not
     * establish a unique slot filler.
     * Require every reached replacement route to start with its Install,
     * with no end, selection or other work before it. Preserve the named
     * source on all routes if any one needs it, including after a failed end.
     */
    computed(write: OperationId): boolean {
        design();
    }

    /** [lld]
     * Account for selected transfers exactly as for destructive loads.
     * An input must own its value and moving a field leaves a partial owner.
     * Return the projected places whose copies became transfers.
     */
    transferred(this: mut<Homes>, transfers: Transfers): Uint32Vector {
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

/** [lld] Identify an immediate read of a closed direct callee input. Joined proofs
 * number calls in their own demand. Such an id cannot name a published input,
 * even when its number also exists in the closed program. Require the taken slot, the selected use, the input mode and the absence of any retained loan to agree before allowing the direct use. */
export function immediateInput(
    program: Program,
    selected: Facts,
    code: Verified,
    call: Call,
    use: Use,
): Id<Input> | null {
    design();
}
