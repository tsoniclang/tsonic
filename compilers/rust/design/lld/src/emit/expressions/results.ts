/** [lld]
 * Owns: The value of an expression at its published event, and the exits its last operation takes.
 * Excludes: Choosing the ways or evaluating operands.
 */

import { design } from "../../../design.js";
import { type mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Point } from "@core/bodies/structure";
import type { Source } from "../frame/source.js";

/** [lld] Preserve evaluation before the named change or normal join. Stage once only when work follows. */
export function afterValue(frame: mut<Frame>, page: Source, value: ExpressionId, at: Point | null): ExpressionId {
    design();
}

/** [lld] Consume failed and replacement at their own phases. An effective content end writes the invocation once and completes with unit. */
export function checkedValue(
    frame: mut<Frame>,
    page: Source,
    at: Point,
    value: ExpressionId,
    unit: boolean,
): ExpressionId | null {
    design();
}
