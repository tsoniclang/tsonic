/** [lld]
 * Owns: The replacement cut and the single installation into a prepared place.
 * Excludes: Duplicating installation on an ordinary continuation.
 */

import type { ImplicitlyCopyable, uint32, mut } from "@platform/core";
import type { Reading } from "../frame/source.js";
import { design } from "../../../design.js";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Point } from "@core/bodies/structure";
import type { InstallValue } from "@program/targets/control/cleanup";

/** [lld] Own the prepared operands of one replacement across both successful and failing ends. A destructive take leaves a vacant slot. Nested cleanup gets its own installation. */
export class Installation implements ImplicitlyCopyable {
    readonly place: ExpressionId;
    readonly value: ExpressionId;
    readonly pointer: uint32 | null;
    readonly empty: boolean;
    constructor(place: ExpressionId, value: ExpressionId, pointer: uint32 | null, empty: boolean) {
        this.place = place;
        this.value = value;
        this.pointer = pointer;
        this.empty = empty;
    }
}

/** [lld] Read Outcomes.replacement at the replace event. Materialize a nontrivial incoming owner before the old end. Bind the supplied indirect destination for the duration of the replacement. Enter its local plan with the prepared operands, or write directly at installation when absent. Return true if the entry owns installation. */
export function replace(
    reading: Reading,
    frame: mut<Frame>,
    at: Point,
    place: ExpressionId,
    value: ExpressionId,
): boolean {
    design();
}

/** [lld] Use the two evaluated native operands held for this entry. Move the supplied source into the selected destination at work.at even on the residual failed-end path. Consume this duty once. Use fillplace after a destructive take, normal assignment for a still-initialized value. */
export function install(
    reading: Reading,
    frame: mut<Frame>,
    work: InstallValue,
    installation: Installation | null,
): void {
    design();
}
