/** [lld] A whole read returned by a call may be a place despite the expression having no local source place. Preserve its backing when an owning conversion takes the checked copy. */
import type { BindingRef } from "@core/bodies/structure";
/** [lld] An initializer with an explicit selected read and proof of a stable source may enter a local read carrier. When the native destination still requires ownership materialize once at the initializer. */
/** [lld] For a directly delivered empty list the written invocation already supplies the owned result. */
import type { Cast } from "@core/bodies/expressions";
/** [lld] When direct growth has queued the installation, retain the place and finish the events without a save. An owning save of a selected read union receives a copy of its payload before widening. */
/** [lld] Transfer a selected anonymous temporary into an owning save before building its wider representation. This leaves the payload and its backing in the same ownership chain. Do not consume a named loan or a saved loan carrier. */
/** [lld]
 * Owns: The observation, the save and the transfer of a value at its use.
 * Excludes: The writing of the expression that gives the value.
 */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import { type Use } from "@program/targets/control/events";
import { type ExpressionId } from "../frame/expression.js";
import { type Frame } from "../frame/frame.js";
import { type Reading } from "../frame/source.js";

/** [lld] What a use makes of the value of its expression: the observation, the save in its operand, the transfer and the events of these steps in their order. inspect says that a test only looks at the value. */
export function received(
    reading: Reading,
    frame: mut<Frame>,
    use: Use,
    value: ExpressionId,
    inspect: boolean,
): ExpressionId {
    design();
}

/** [lld] Whether an operand is only selected or lent. */
export function selects(use: Use): boolean {
    design();
}

/** [lld] For an unsaved test of a read narrowed between two field-based union reads, retain the original tag and visit both handoffs in order. Every other operand uses its selected conversion. */
export function sameTag(reading: Reading, frame: Frame, use: Use, cast: Cast<Use>): boolean {
    design();
}

/** [lld] Observe once. Restore value delivery when an approved read cannot enter this native local. */
export function initialOperand(
    reading: Reading,
    frame: mut<Frame>,
    id: BindingRef,
    use: Use,
    source: ExpressionId,
): ExpressionId {
    design();
}
