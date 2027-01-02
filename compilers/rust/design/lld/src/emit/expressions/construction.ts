/** [lld]
 * Bind a pointer adapter to its field type before storing it. The input lifetime belongs to each call, including when the adapter copies a scalar.
 * Install the address of a scalar in a generic loan field. Never add another address when the input already supplies a reference.
 * A structural record supplies the field type at its written position, even if the selected storage has already substituted a tagged union.
 * Determine union delivery to a parameter field from the argument of the written owner.
 * Use the corresponding physical class for field indexing and storage, never for choosing a generic arm.
 * Resolve the physical owner and its fields through the binding correspondence.
 * Keep the written binding for order, address, modes and generic obligations.
 * Owns: Installation into one typed receiver in selected order.
 * Register a direct element at its field position as soon as its operand block has finished.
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
 * Retain an item separately only on the path requiring separate installation.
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

/** [lld] Dense array or list elements can form a single expression when no item has an independent save,
 * retained loan, coercion binding, or duty. Keep each element's work at its position. */
export function directSequence(frame: Frame, page: Source, node: Construct<Use>): boolean {
    design();
}

/** [lld] Finish a single element inside its operand block, preserving conversion and installation order. */
export function sequenceItem(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Install a selected field once. Preserve an independent owner until the object is complete. */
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
