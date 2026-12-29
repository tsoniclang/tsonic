/** [lld]
 * Owns: Installation into one typed receiver in selected order.
 * Excludes: Choosing the acquired prefix or pairing a store with a nearby build.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut, uint32 } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";

import type { BindingRef } from "@core/bodies/structure";
import type { AppendRange, FieldGroup, Initializer } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Assemble the selected receiver only after all installs have succeeded. */
export function completeReceiver(frame: mut<Frame>, page: Source, receiver: BindingRef): ExpressionId {
    design();
}
/** [lld] At the selected completion, assign the assembled receiver once before entering the continuation. */
export function assembleReceiver(frame: mut<Frame>, page: Source, conditional: boolean): void {
    design();
}

/** [lld] Keep the two physical alternatives for a constructor member until the whole-home mark is known. */
export function receiverField(
    frame: mut<Frame>,
    page: Source,
    receiver: BindingRef,
    index: uint32,
    write: boolean,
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
