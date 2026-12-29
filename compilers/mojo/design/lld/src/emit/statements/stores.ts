/** [lld]
 * Owns: The replacement cut and the single installation into a prepared place.
 * Excludes: Duplicating installation on an ordinary continuation.
 */

import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { Frame } from "../frame/frame.js";
import type { ExpressionId } from "../frame/expression.js";
import type { Point } from "@core/bodies/structure";
import type { InstallValue } from "@program/targets/control/cleanup";

/** [lld] Read Outcomes.replacement at the replace event. Enter its local plan with the prepared operands, or write directly at installation when absent. */
export function replace(
    frame: mut<Frame>,
    at: Point,
    place: ExpressionId,
    value: ExpressionId,
    installation: Point,
): void {
    design();
}

/** [lld] Move the supplied source into the selected destination at work.at even on the residual failed-end path. Consume this duty once. */
export function install(frame: mut<Frame>, work: InstallValue): void {
    design();
}
