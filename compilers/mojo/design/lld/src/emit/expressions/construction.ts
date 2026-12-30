/** [lld]
 * Owns: Installation into one typed receiver in selected order.
 * Excludes: Choosing the acquired prefix or pairing a store with a nearby build.
 */

import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { BindingRef, ExpressionRef } from "@core/bodies/structure";
import type { AppendRange, Construct, FieldGroup, Initializer } from "@core/bodies/expressions";
import type { Use } from "@program/targets/control/events";

/** [lld] Install at the selected position and phase. Publish this duty only when the field has been acquired. Use typedInput for a selected list or array element. Element ownership is by value. The delivered type includes an owned union save. Apply typedInput to that type so a saved element is packaged once. */
export function installField(
    reading: Reading,
    frame: mut<Frame>,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): void {
    design();
}

/** [lld] A single spread uses the native extending operation. Reserve once only when the full size is available before any install without evaluating later source expressions early. Use the view of a whole list for List.extend, appendcopied for other read views and appendarray or appendlist for consumed owners. Event.giveTo alone never grants a move. */
export function appendRange(
    reading: Reading,
    frame: mut<Frame>,
    receiver: BindingRef,
    range: AppendRange<Use>,
    value: ExpressionId,
): void {
    design();
}

/** [lld] Bind the spread value at group.binding before the dispatcher visits each selected initializer in order. Preserve even an empty group. Save every typed FieldGroup.parts binding from the corresponding source slot in layout order, including displaced values with a checked end. Only fields schedules installations. A source already saved at group.binding supplies the local directly. An owned source is taken apart by `ownedParts` and `leaveParts`. An installed part is read from its saved binding, never taken twice from the original object. */
export function installGroup(reading: Reading, frame: mut<Frame>, group: FieldGroup<Use>, value: ExpressionId): void {
    design();
}

/** [lld] Write the value of a list, an array or a record. A list that may extend the place of its store takes the forms of growth.ts. */
export function writeConstruct(
    reading: Reading,
    frame: mut<Frame>,
    id: ExpressionRef,
    node: Construct<Use>,
): ExpressionId | null {
    design();
}
