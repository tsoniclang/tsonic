/** [lld]
 * Whether a value may be taken later than it was observed. The answer depends on the whole interval between the two
 * points, on both ways through a failure. No target asks this again: it reads Use.save.
 * For repeated checked uses, establish whether the read at the source is fixed even at the bound check. Keep a changing, computed, effectful or suspended index.
 */

import { design } from "../../../design.js";
import type { ImplicitlyCopyable } from "../../../platform/core.js";
import type { Outline } from "../../rows/outline.js";
import type { SlotId } from "../../../core/storage/slot.js";
import type { Uint32Vector } from "../../../base/identity/uint32-vector.js";
import type { Fillers } from "../../../core/bodies/fillers.js";
import type { PointUses } from "../../../core/bodies/uses.js";
import type { Use, Verified } from "../../../core/bodies/verified.js";
import type { ExpressionRef } from "../../../core/bodies/structure.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { Homes } from "../control/homes.js";

/** [lld]
 * Whether something between the observation and the use can change what the use would read, or ends with a failure
 * that has to release the value. A suspended home is always held. Otherwise ask `crossed` for the interval. A single
 * read loan of one consumer needs no home of its own (directRights): the same grant recorded at acquisition and at use
 * is one right.
 *
 * A value is not held when the whole delivered expression is steady. Steady are a literal, a module constant or a plain
 * field of it, a plain field of an owned local or input, and infallible arithmetic, comparison and negation over steady
 * operands. A module constant lies in static memory, so nothing changes or ends it. The local or input must be
 * stable, in scope at the use, and neither consumed, partial nor conditional. Every operand is checked with its
 * operations: a conversion, a decision, a call, a failing scalar or a copy that runs code ends the property. A read
 * through a loan is not steady, since its referent can change without a write to this home. An input that is lent for
 * reading is the exception: the caller keeps that loan for the whole call, so nothing can change the value or its plain
 * fields before the body ends.
 *
 * An expression that only lends is steady if its place is fixed. The root is an owned local or input, or a loan local
 * or input with one value (`SlotState.sole`) followed by its target. Only plain fields follow. Changes of the value
 * do not matter: the place stays the same, and the checker refuses a change that meets the loan. The root must be in
 * scope at the use and neither partial nor conditional.
 */
export function held(code: Verified, points: PointUses, homes: Homes, maker: OperationId, use: Use): boolean {
    design();
}

/** [lld]
 * Whether the maker gives the same value, without an effect, if it runs only at the site. This is the proof of a steady
 * value without the questions about its home. Ask it after the interval test `crossed`. A direct operand gives its points
 * to that test: it runs in its own place before its later siblings, so that in `f(next(), other())` the second call does
 * not separate the first value from `f`.
 */
export function settled(
    code: Verified,
    points: PointUses,
    homes: Homes,
    maker: OperationId,
    site: OperationId,
): boolean {
    design();
}

/** [lld]
 * The home of each expression whose value the parent reads before its handoff, without a take of its own. Match that
 * read to the one producer in the child, and apply `held` to the interval. Zero where the expression stands at its use.
 */
export function heldReads(code: Verified, points: PointUses, makers: Fillers, homes: Homes): Uint32Vector {
    design();
}

/** [lld] An unchanged read whose root still exists at the use. */
export function fixed(code: Verified, points: PointUses, homes: Homes, ref: ExpressionRef, site: OperationId): boolean {
    design();
}

/** [lld]
 * An index slot and the variable that it copies.
 */
export class CopiedIndex implements ImplicitlyCopyable {
    readonly index: SlotId;
    readonly original: SlotId;

    constructor(index: SlotId, original: SlotId) {
        design();
    }
}

/** [lld]
 * Whether every access that selects with the copied index can select with the variable itself. Read the operations from
 * the copy to the end of its block, then go outward through the owners. Every access that is reached through a loan of
 * the element counts too: its support names the index in `through`. A change of the variable before such an access keeps
 * the home. A change after the last one does not. The other arm of a choice never runs after the copy. In the other parts
 * of a loop or a handler the order is not known, so an access there keeps the home.
 */
export function keepsIndex(code: Verified, outline: Outline, maker: OperationId, copy: CopiedIndex): boolean {
    design();
}
