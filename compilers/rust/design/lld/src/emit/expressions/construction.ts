/** [lld]
 * Owns: Installation into one typed receiver in selected order.
 * Excludes: Choosing the acquired prefix or pairing a store with a nearby build.
 */

import { design } from "../../../design.js";
import type { Source } from "../frame/source.js";
import { type mut } from "@platform/core";
import type { TypeId } from "@types/rows/type-rows";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { BindingRef } from "@core/bodies/structure";
import type { IdList } from "@base/identity/list";
import type { Expression } from "../../tree/expression.js";
import type { AppendRange, Construct, FieldGroup, Initializer } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Assemble the selected receiver only after all installs have succeeded. */
export function completeReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): ExpressionId {
    design();
}
/** [lld] Make the receiver and its separate fields options. Called at a conditional completion and at a choice whose one side ends a
 * field, both before the routine is printed. */
export function markReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): void {
    design();
}
/** [lld] At the selected completion, assign the assembled receiver once before entering the continuation. */
export function assembleReceiver(frame: mut<Frame>, page: Source, conditional: boolean): void {
    design();
}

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

/** [lld] A field that a spread takes, delivered from the type of the source field to the type of the destination field. */
export function spreadField(
    frame: mut<Frame>,
    page: Source,
    field: Initializer<Use>,
    value: ExpressionId,
): ExpressionId {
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

/** [lld] Open a new list whose first range is this value: reserve the full length, then add the saved items that stand before the
 * range. Gives the source of the range, which has a name if it can be used once only. Called by the list literal. */
export function openList(
    frame: mut<Frame>,
    receiver: BindingRef,
    range: AppendRange<Use>,
    value: ExpressionId,
    items: IdList<Expression>,
): ExpressionId {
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

/** [lld] Reserve the constructor receiver's selected native field homes before the first assignment. Outcomes.completesReceiver selects the assembly point. */
export function declareReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): void {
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
