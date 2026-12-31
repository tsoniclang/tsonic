/** [lld]
 * Owns: The parts of a constructed object, list and array: fields, runs of elements and their events.
 * Excludes: The operands and their order, which expression.ts owns.
 */
import { design } from "../../../design.js";
import { type Initializer, type AppendRange, type FieldGroup, type ConstructionPart } from "@core/bodies/expressions";
import { type BindingRef } from "@core/bodies/structure";
import { type mut } from "@platform/core";
import { type Use } from "@program/targets/control/events";
import { type ExpressionId } from "../frame/expression.js";
import { type Frame } from "../frame/frame.js";
import { type Reading } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import { type TypeId } from "@types/rows/type-rows";
import { type Expression } from "../../tree/expression.js";

/** [lld] One field of a constructed value, and the event of its installation. */
export function installField(
    reading: Reading,
    frame: mut<Frame>,
    receiver: BindingRef,
    field: Initializer<Use>,
    value: ExpressionId,
): void {
    design();
}

/** [lld] The runtime call that adds a prepared run of elements. */
export function rangeCall(
    reading: Reading,
    frame: mut<Frame>,
    base: ExpressionId,
    range: AppendRange<Use>,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Adds a prepared run of elements and completes its events. */
export function appendRange(
    reading: Reading,
    frame: mut<Frame>,
    receiver: BindingRef,
    range: AppendRange<Use>,
    value: ExpressionId,
): void {
    design();
}

/** [lld] The events of neighbouring elements that are installed together. */
export function installGroup(reading: Reading, frame: mut<Frame>, group: FieldGroup<Use>, value: ExpressionId): void {
    design();
}

/** [lld] The native name of a field of a constructed record. */
export function recordField(
    frame: mut<Frame>,
    type: TypeId,
    field: Initializer<Use>,
    value: ExpressionId,
    fields: mut<IdList<Expression>>,
): void {
    design();
}

/** [lld] Whether the first item of a new collection can fail while nothing is in it. Then the item comes before the collection, because Mojo wants an end of the collection on every way. The question goes into the operands of the item. */
export function firstFails(reading: Reading, frame: Frame, type: TypeId, part: ConstructionPart<Use>): boolean {
    design();
}
