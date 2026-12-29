/** [lld] Install each already evaluated construction component exactly once. */
import { design } from "../../../design.js";
import type { AppendRange, Initializer } from "@core/bodies/expressions";
import type { mut } from "@platform/core";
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
