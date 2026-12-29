/** [lld]
 * Owns: Safe slice, bounds and split operations.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import type { Source } from "../frame/source.js";
import { design } from "../../../design.js";
import type { mut } from "@platform/core";
import type { ExpressionId, Frame } from "../frame/frame.js";
import type { Event, Use } from "@program/targets/control/events";
import type { Split } from "@core/bodies/statements";
import type { Pair } from "../../tree/statement.js";

/** [lld] Read the BoundCheck from this event. Use its saved operands, measure a dynamic base once and route a failure through this event before indexing or splitting. */
export function bound(frame: mut<Frame>, page: Source, event: Event, base: ExpressionId): void {
    design();
}

/** [lld] Use the runtime split with the original site. Pass slice results directly, including borrowed results of a nested call. Route failure at begin and bind the two disjoint parts only on success. */
export function split(frame: mut<Frame>, page: Source, row: Split<Use>, source: ExpressionId, at: ExpressionId): Pair {
    design();
}

/** [lld] Retain the specified backing when forming a supported slice. */
export function sliceBase(frame: mut<Frame>, source: Use, value: ExpressionId): ExpressionId {
    design();
}
