/** [lld] Keep the retained read of the returned record on its generic fields as well as the record itself. Other initializers use the origin of their fields. */
/** [lld] When a record stores a read field, adapt a whole native union to the read representation of the field before storing it. Retain an existing view, the original owner and any selected reordering. Apply the same rule to spread fields. */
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
import type { Id } from "@base/identity/id";
import type { Type } from "../../tree/type.js";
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
    readonly read: Id<Type> | null;

    constructor(frame: Frame, type: TypeId, node: Construct<Use>, read: Id<Type> | null) {
        design();
    }

    add(
        reading: Reading,
        frame: mut<Frame>,
        field: Initializer<Use>,
        value: ExpressionId,
        fields: mut<IdList<Expression>>,
    ): void {
        design();
    }
}

/** [lld] Preserve a saved or literal leading operand. Hold other values until the group is ready. */
export function listOperand(reading: Reading, frame: mut<Frame>, use: Use, value: ExpressionId): ExpressionId {
    design();
}

/** [lld] Keep each prepared fixed array element in its own named home up to literal consumption. An existing temporary move already has such a home. */
export function arrayOperand(
    reading: Reading,
    frame: mut<Frame>,
    use: Use,
    element: TypeId,
    value: ExpressionId,
): ExpressionId {
    design();
}

/** [lld] Install the prepared leading group in order on the settled receiver. The caller completes the one group event after all fields. */
export function installLeading(
    reading: Reading,
    frame: mut<Frame>,
    node: Construct<Use>,
    items: IdList<Expression>,
): void {
    design();
}
