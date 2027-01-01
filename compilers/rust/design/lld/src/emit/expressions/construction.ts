/** [lld]
 * Owns: Installation into one typed receiver in selected order.
 * Taking an adjacent element from the frame also records the substitution for its field home.
 * Excludes: Choosing the acquired prefix or pairing a store with a nearby build.
 */

import { design } from "../../../design.js";
import type { IdList } from "@base/identity/list";
import type { AppendRange, Construct, FieldGroup, Initializer } from "@core/bodies/expressions";
import type { BindingRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Expression } from "../../tree/expression.js";

/** [lld]
 * An item of a list literal waits in a name until all items are there.
 */
export function heldItem(frame: mut<Frame>, page: Source, element: TypeId, value: ExpressionId): ExpressionId {
    design();
}

/** [lld]
 * The value is the binding itself that keeps this use. A part of a construction is then that owner and gets no second name.
 */
export function savedOwner(frame: Frame, use: Use, value: ExpressionId): boolean {
    design();
}

/** [lld] Before a completed fixed receiver is read, substitute its consecutive unsaved plain parts in reverse stack order. All initializations run once in original order in the array. Stop at the first separate save, duty, different position or statement. */
export function gatherArray(frame: mut<Frame>, page: Source, node: Construct<Use>): void {
    design();
}

/** [lld] Install at the selected position and phase. Publish this duty only when the field has been acquired. */
export function installField(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): void {
    design();
}

/** [lld] Evaluate the first range once. Reuse a whole place or a named value. Otherwise save the value before reading its length and its items. */
export function rangeSource(
    frame: mut<Frame>,
    page: Source,
    range: AppendRange<Use>,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Reserve space for the leading range and all fixed items. Append the saved items preceding that range in source order. */
export function openList(
    frame: mut<Frame>,
    receiver: BindingRef,
    range: AppendRange<Use>,
    source: ExpressionId,
    items: IdList<Expression>,
): void {
    design();
}

/** [lld] Reserve space including remaining elements. Use Event.giveTo at install for the named store only. Otherwise perform the given range transfer. */
export function appendRange(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    range: AppendRange<Use>,
    value: ExpressionId,
): void {
    design();
}

/** [lld] Bind the source once. Materialize each FieldGroup.parts home in source layout order before the selected initializer list, keeping overwritten values for their projected ends. */
export function installGroup(frame: mut<Frame>, page: Source, group: FieldGroup<Use>, value: ExpressionId): void {
    design();
}

/** [lld] Whether control leaves the evaluation of this use with a value. */
export function arrives(page: Source, use: Use): boolean {
    design();
}

/** [lld] Whether every part of the construction arrives, so that the object exists. */
export function buildsAll(page: Source, node: Construct<Use>): boolean {
    design();
}
