import type { ExpressionId } from "../frame/expression.js";
/** [lld] Use the exact comparison and the named fault at the element or pattern point. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { BoundCheck, Event } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Read the prepared index and length. Only for an emitted check, bind MeasuredLength from the already evaluated collection at its supplied point. Honor inclusive, Proven, AlwaysCheck and TestOnly. Use Event.site and protect only the fault at Event.failed, after both operands and length handoff. Account for an elided check by its supplied policy. */
export function checkBound(
    frame: mut<Frame>,
    source: Source,
    check: BoundCheck,
    event: Event,
    base: ExpressionId | null,
): void {
    design();
}
