import type { ExpressionId } from "../frame/expression.js";
/** [lld] Use the exact comparison and the named fault at the element or pattern point. */
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { BoundCheck, Event, Location, Use } from "@program/targets/control/events";
import type { ConstantId } from "@core/storage/constant";
import type { BindingRef } from "@core/bodies/structure";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";

/** [lld] A scalar index read whose native home is a simple name. No acquiring, converting, observing, measuring or successful check may run extra work. The check can read the same name at the selected position. */
export function localIndex(frame: Frame, source: Source, event: Event, input: Use): boolean {
    design();
}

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

/** [lld] Say whether an emitted check reads the home of this input, as index or as length. Such an input keeps its home and does not go into the call unnamed. */
export function checkReads(source: Source, event: Event, input: Use): boolean {
    design();
}

/** [lld] Whether the policy leaves the check out of this build. */
export function omitted(source: Source, check: BoundCheck): boolean {
    design();
}

/** [lld] Whether the operand is the home itself or a part of it. */
function rooted(input: Location | ConstantId, home: BindingRef): boolean {
    design();
}
