/** [lld]
 * Owns: Safe slice, bounds and split operations.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { BoundCheck, Use } from "@program/targets/control/events";
import type { Split } from "@core/bodies/statements";
import type { Pair } from "../../tree/statement.js";

/** [lld] Compare the saved index and length with the selected policy before native indexing. */
export function bound(
    frame: mut<Frame>,
    page: Source,
    check: BoundCheck,
    index: ExpressionId,
    length: ExpressionId,
): void {
    design();
}

/** [lld] Use split_at or split_at_mut once at the checked boundary. Preserve both selected outputs. */
export function split(frame: mut<Frame>, row: Split<Use>, source: ExpressionId, at: ExpressionId): Pair {
    design();
}

/** [lld] Retain the specified backing when forming a supported slice. */
export function sliceBase(frame: mut<Frame>, source: Use, value: ExpressionId): ExpressionId {
    design();
}
