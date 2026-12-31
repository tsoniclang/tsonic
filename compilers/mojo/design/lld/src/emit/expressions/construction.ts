/** [lld]
 * Owns: The parts of a constructed object, list and array: fields, runs of elements and their events.
 * Excludes: The operands and their order, which expression.ts owns.
 */
import { design } from "../../../design.js";
import { type Construct, type Initializer, type AppendRange, type FieldGroup } from "@core/bodies/expressions";
import { type BindingRef } from "@core/bodies/structure";
import { type mut } from "@platform/core";
import { type Use } from "@program/targets/control/events";
import { type ExpressionId } from "../frame/expression.js";
import { type Frame } from "../frame/frame.js";
import { type Reading } from "../frame/source.js";
import { IdList } from "@base/identity/list";
import { type TypeId } from "@types/rows/type-rows";
import { type Expression } from "../../tree/expression.js";

/** [lld] Write one collection element. The caller completes the shared installation event after the entire group. */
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

/** [lld] Only an explicit whole initializer uses positions. If the source supplies fields in a different order, save in source order before filling the argument positions. */
export class RecordInputs {
    readonly type: TypeId;
    readonly reordered: boolean;

    constructor(frame: Frame, type: TypeId, node: Construct<Use>) {
        design();
    }

    add(frame: mut<Frame>, field: Initializer<Use>, value: ExpressionId, fields: mut<IdList<Expression>>): void {
        design();
    }
}
