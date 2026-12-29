/** [lld] Install each already evaluated construction component exactly once. */
import { design } from "../../../design.js";
import type { AppendRange, FieldGroup, Initializer } from "@core/bodies/expressions";
import type { borrow, mut } from "@platform/core";
import type { Use } from "@program/targets/control/events";
import type { ExpressionId } from "../frame/expression.js";
import type { Frame } from "../frame/frame.js";
import type { Source } from "../frame/source.js";
import type { Stored } from "../values/place.js";

/** [lld] Write the selected field or element in part order. Change its occupancy at install only. */
export function installField(
    frame: mut<Frame>,
    source: Source,
    receiver: ExpressionId,
    part: Initializer<Use>,
    value: Stored,
): void {
    design();
}

/** [lld] At AppendRange.install use Event.giveTo only for its exact matching store. Prepare that suffix with the supplied remaining count and access. Keep all other copies and ends. */
export function appendRange(
    frame: mut<Frame>,
    source: Source,
    receiver: ExpressionId,
    part: AppendRange<Use>,
    value: Stored,
): void {
    design();
}

/** [lld] Bind the evaluated spread source once, even for no fields. The caller then visits its field initializers in order through installField. */
export function installGroup(frame: mut<Frame>, source: Source, group: FieldGroup<Use>, value: Stored): void {
    design();
}

/** [lld] For a direct list literal, select the full range operand of a Part with no intermediate obligation. No selector or check may be lost. */
export function denseRange(source: Source, part: AppendRange<Use>): boolean {
    design();
}

/** [lld] Read the sole source of an eligible full range directly from the selected call. */
export function rangeInput(source: Source, part: AppendRange<Use>): borrow<Use, source> {
    design();
}
