/** [lld]
 * Owns: Connect a selected value with all the implicit acquisitions that supply it.
 * Excludes: Consumer lifetime proofs and writer representation.
 */
import { design } from "../../../design.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { ExpressionRef, Point } from "../../../core/bodies/structure.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { Verified } from "../../../core/bodies/verified.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { PlaceId } from "../../../core/storage/place.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { mut, uint32 } from "../../../platform/core.js";

/** [lld]
 * Recognize the temporary read loan introduced by a module field access.
 * Match the checked dereference and every plain field to the written
 * projections and the base Read. Require its reached borrow of that very
 * whole constant into this temporary. Exclude indices and user aliases.
 */
export function moduleField(code: Verified, points: PointUses, from: OperationId, place: PlaceId): boolean {
    design();
}

/** [lld]
 * Recognize an immutable local or temporary holding a checked read loan,
 * with exactly one dereference at the holder or at its loan field.
 */
export function readHolder(code: Verified, root: SlotId, place: PlaceId): boolean {
    design();
}

/** [lld] Index all direct source places of each approved declaration in one list per slot. */
export class DeclarationLoans {
    constructor(count: uint32) {
        design();
    }
    /** [lld] Store every permitted alternative, including a single direct source. */
    add(this: mut<DeclarationLoans>, slot: SlotId, sources: Uint32Vector): void {
        design();
    }
    /** [lld] First source index or zero. */
    first(slot: SlotId): uint32 {
        design();
    }
    /** [lld] Next source index or zero. */
    next(index: uint32): uint32 {
        design();
    }
    /** [lld] Verified place number at this index. */
    place(index: uint32): uint32 {
        design();
    }
}

/** [lld] Resolve a reached installation of a whole temporary to its slot. */
export function installedSlot(code: Verified, points: PointUses, point: Point | null): SlotId | null {
    design();
}

/** [lld] The result supplied by either arm of a completed decision. */
export class InstalledChoice {
    /** [lld] The decision whose completion includes the selected arm. */
    readonly decision: OperationId;
    /** [lld] The one whole owned temporary installed by both arms. */
    readonly slot: SlotId;
    constructor(decision: OperationId, slot: SlotId) {
        design();
    }
}

/** [lld]
 * Require two reached installations of the same whole temporary for a
 * conditional, short circuit or coalescing expression. Return its slot
 * and the completing decision together. Publication checks correspondence
 * to the two blocks. Neither write alone supplies the result.
 */
export function choiceSource(code: Verified, points: PointUses, ref: ExpressionRef): InstalledChoice | null {
    design();
}

/** [lld]
 * Follow the two recorded writes of each conditional into the same temporary.
 * Require unchanged type and an implicit acquisition of a place on every leaf.
 * An empty set rejects the entire tree. No separate lifetime or join analysis.
 */
export class ChoiceSources {
    /** [lld] Verified copy operations at the leaves. */
    readonly copies: Uint32Vector;
    /** [lld] Verified installation operations supplying each choice. */
    readonly installs: Uint32Vector;
    constructor(code: Verified, points: PointUses, ref: ExpressionRef, slot: SlotId) {
        design();
    }
}

/** [lld]
 * Index sole, non-retaining consumers. A comparison, text join or read call
 * reads its operand directly. A choice can also pass through one temporary
 * borrow to the same consumer or initialize an approved constant loan.
 */
export class Readers {
    /** [lld] One-based direct reader operation, zero for any other use. */
    readonly direct: Uint32Vector;
    /** [lld] One-based consumer of a conditional result, including indirect reads. */
    readonly choices: Uint32Vector;
    /** [lld] Require a single consumer of each intermediate temporary. */
    readonly counts: Uint32Vector;
    constructor(code: Verified, lent: DeclarationLoans | null) {
        design();
    }
}
