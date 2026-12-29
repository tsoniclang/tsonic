import type { ExpressionId } from "../frame/expression.js";
/** [lld] Use the exact comparison and the named fault at the element or pattern point. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { BoundCheck } from "@program/targets/control/events";
import type { SourceSite } from "@program/rows/program";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] Read the prepared index and length. Only for an emitted check, bind MeasuredLength from the already evaluated collection at its supplied point. Honor inclusive, Proven, AlwaysCheck and TestOnly. Emit the located native failure only on the specified edge. */
export function checkBound(
    frame: mut<Frame>,
    source: Source,
    check: BoundCheck,
    site: SourceSite,
    base: ExpressionId | null,
): void {
    design();
}
