/** [lld]
 * For each read supported by a lent declaration, include every source place in its declaration chain
 * in the same demand at the operation and any extended handoff. Never choose
 * an implicit move from the lent binding itself.
 * Owns: Decide which implicit acquisitions can take an owned place at selection.
 * Excludes: Changing the checked instructions or selecting native storage.
 */
import type { DeclarationLoans } from "./sources.js";
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { PlaceId } from "../../../core/storage/place.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { borrow, owned } from "../../../platform/core.js";
import type { Outline } from "../../rows/outline.js";
import type { Program } from "../../rows/program.js";

/** [lld] Storage that must outlive an immediate acquisition. Both maps are absent when empty. */
export class DelayedReads {
    /** [lld] All possible original places for each declaration loan. Visit shared ancestors once per demand. */
    readonly declarations: DeclarationLoans | null;
    /** [lld] One-based verified call handoff for each implicit copy. Zero if absent. */
    readonly handoffs: Uint32Vector | null;
    constructor(declarations: owned<DeclarationLoans | null>, handoffs: owned<Uint32Vector | null>) {
        design();
    }
}

/** [lld]
 * Never decide a transfer from a single closed layout for an open
 * composition. Retain the checked copy unless both the permission and
 * the independence of the path are available for its whole range.
 * Keep the original acquisition point. For an implicit copy of a non-scalar
 * determine whether a subsequent demand for the old occupant is reachable.
 * Restrict transfers to independent owned roots, their fixed fields and
 * the final active payload of a union. Keep the
 * checked access on a borrowed, captured, indexed or observably ended owner.
 * Count overlapping paths in either direction, but allow independent fields.
 *
 * Traverse the proved continuations backwards from each requirement, joining
 * by union. Separate entering a compound operation from completing it. Include
 * empty blocks, back edges, both arms, handlers, finalizers and their resumes,
 * failed ends, suspension, resume and close. An installation cuts off demand
 * only for the installed place and its descendants on its successful path.
 * Writing a strict part requires the enclosing occupant at the write.
 * When an index, dereference or other step leaves overlap possible without
 * proving a complete installation, require the occupant as well. Different
 * fields at the first differing step are independent.
 * A terminal arm must name an actual alternative of its union.
 * Charge its demand to the entire union. Distinct arms never establish
 * disjoint storage. Only an installation of the union or an ancestor
 * replaces it completely. Group candidate
 * acquisitions only at equal paths, including the payload type.
 * Reaching the acquisition again through a back edge counts as a later use.
 *
 * Require the old occupant at reads, takes, observable ends and through the
 * extent of dependent loans, captures, selectors, backing and saved places.
 * A plain end imposes no read. A read supplied by a stable loan keeps its
 * source through handoff. For a call reading a temporary loan of a copy,
 * require its original place at the recorded handoff even without a
 * supporting grant. Include every supporting slot and extend each lent
 * declaration chain to the same point. This rules out a move of the copy
 * itself and an intervening transfer of an overlapping owner. A disjoint
 * field can still transfer independently.
 * Compute once for the body and use the same decisions for access and homes.
 * Preserve a proven declaration loan. Its reads may lend or copy, never move.
 */
export class Transfers {
    readonly code: borrow<Verified, code>;
    constructor(program: Program, code: Verified, outline: Outline, points: PointUses, delayed: DelayedReads) {
        design();
    }

    /** [lld]
     * Lend an implicit acquisition whose single temporary consumer reads it
     * for a comparison, text construction or a reading input. Prove stability
     * through the consumer and retain this demand in the transfer analysis.
     * A choice forwards this answer through both installations together.
     * An approved declaration keeps all its source demands at later uses.
     */
    lends(id: OperationId): boolean {
        design();
    }

    /** [lld] True only for an implicit acquisition selected as a transfer. */
    moves(id: OperationId): boolean {
        design();
    }
}

/** [lld]
 * Permit the original input through handoff only for an implicit copy whose
 * checked backing, selectors and loans remain stable. Include changes made
 * by simultaneous arguments and their parent rights. Within a single root
 * use the same path comparison as demand. A change is disjoint only if two
 * paths diverge at ordinary fields before any index, arm or loan step.
 * Keep whole-slot protection for selectors, dependent backing slots,
 * changes to a prefix and any uncertainty. For a dependent read,
 * require a constant holder (possibly a field holding the loan) or a
 * temporary read result for a call input. Require every support to certify the same read
 * place. Each grant must be a reached read borrow of its backing or of
 * its parent's checked place, or a call yielding the read loan directly
 * or in a field. A mutable result cannot supply this permission.
 * A direct read of a module constant can introduce a temporary
 * loan without a support edge. Require moduleField to identify that
 * exact grant and its plain fields. Preserve the holder through use.
 * Use the actual holder and PointUses.supporting at acquisition, including
 * all alternative sources, required parents and selectors. Keep the holder
 * and every live dependency in scope through the handoff. A forwarding
 * temporary already gone before acquisition contributes its source, not
 * an address. Do not replay a producer or infer a returned
 * address from an owner. Project fields, common union fields, arms and
 * checked array elements only while their roots and selectors are stable.
 * Preserve every dependent slot through and including the call. Later reads of
 * that grant do not retain the new copy. The consumer must still be unique
 * and must not retain its input after the handoff. An explicit clone,
 * a crossing suspension or uncertain protection requires a saved value.
 * From an arm, check the rest of that arm and the continuation following
 * its choice. For an intervening choice, require the same protection
 * at the test and throughout every reached arm, including nested choices.
 * Keep the acquisition when any arm may invalidate it. Never follow an
 * alternative of the arm that supplied the read. A loop, cleanup scope
 * or protected region still interrupts the proof.
 */
export function stableRead(
    code: Verified,
    outline: Outline,
    source: OperationId,
    handoff: OperationId,
    points: PointUses,
): boolean {
    design();
}

/** [lld]
 * Whether the operation leaves this slot, or what is observed in it, as it is. A take, a store and a mutable use of the
 * slot are changes, except where the observed place proves another part of it.
 */
export function preserved(code: Verified, slot: SlotId, id: OperationId, observed: PlaceId | null): boolean {
    design();
}
