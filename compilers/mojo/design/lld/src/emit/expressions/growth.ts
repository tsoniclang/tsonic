import type { List } from "@platform/list";
/** [lld] A call that reads its destination must finish into a separate local before a replacement can reuse that storage. Test the receiver and each argument against both the destination and its backing, using the same overlap test as interpolation. */
/** [lld] Select fixed array literals by their initialization shape. Permit an empty list expression only on direct owned delivery with no partial storage, suspended receiver, cleanup or later save. */
/** [lld] Fixed growth outside a generic constructor uses the selected closed list type. */
/** [lld]
 * Owns: An existing list or text that takes over the parts of its own replacement.
 * Data and work: Evaluate every added part before exchanging or mutating the previous list. A final call can
 *   still read that list or fail.
 * Excludes: The permission, which `Event.giveTo` gives, the evaluation of the parts and the replacement of the place.
 */

import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { Construct, Interpolate } from "@core/bodies/expressions";
import type { Store } from "@core/bodies/statements";
import type { ExpressionRef } from "@core/bodies/structure";
import type { mut, uint32 } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";
import type { Expression } from "../../tree/expression.js";

/** [lld] A fresh value. */
export const growsNot: uint32 = 0;

/** [lld] The value of the store itself. Its calls stand where the store stands. */
export const growsPlace: uint32 = 1;

/** [lld] An arm, another type or a replacement with work. The arm takes the content out of the place and gives it. */
export const growsArm: uint32 = 2;

/** [lld] The form for a list whose first part spreads the granted list. A list with elements of a planned release stays fresh. */
export function fixedLiteral(reading: Reading, node: Construct<Use>): boolean {
    design();
}
export function emptyLiteral(frame: Frame, node: Construct<Use>, use: Use | null): boolean {
    design();
}

export function growsList(reading: Reading, frame: Frame, id: ExpressionRef, node: Construct<Use>): uint32 {
    design();
}

/** [lld] The form for a compound store, whose old text then needs no copy. */
export function growsOld(reading: Reading, frame: Frame, node: Store<Use>): uint32 {
    design();
}

/** [lld] The form for a text whose first part reads the granted text, directly or as the old text of a compound store. */
export function growsText(reading: Reading, frame: Frame, id: ExpressionRef, node: Interpolate<Use>): uint32 {
    design();
}

/** [lld] Whether the place holds another type than this value, so that the content that grows is one arm of it. */
export function growsInside(reading: Reading, frame: Frame, id: ExpressionRef): boolean {
    design();
}

/** [lld] One evaluated part until all parts are ready: a place, a literal or a name. */
export function heldPart(frame: mut<Frame>, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] The place that receives the calls: the place of the store, or the content that an arm takes out of it now. */
export function growTarget(frame: mut<Frame>, way: uint32, type: TypeId): ExpressionId {
    design();
}

/** [lld] The calls wait in the frame for their store, or an arm writes them and gives its content. */
export function grown(
    frame: mut<Frame>,
    way: uint32,
    type: TypeId,
    target: ExpressionId,
    calls: IdList<Expression>,
): ExpressionId {
    design();
}

/** [lld] Write the calls that wait for this store. Grow in place when shared permits reuse and the replacement has no work beyond the store's own unconditional install at its completion point. False without any. */
export function writeGrown(frame: mut<Frame>): boolean {
    design();
}

/** [lld] For a sum delivered to the current store, use the checked places and their backing storage to decide whether direct result construction would overwrite an operand. Separate record fields do not conflict. This does not grant permission to grow a place. */
export function readsDestination(
    reading: Reading,
    frame: Frame,
    id: ExpressionRef,
    parts: List<Use>,
    receiver: Use | null,
): boolean {
    design();
}
