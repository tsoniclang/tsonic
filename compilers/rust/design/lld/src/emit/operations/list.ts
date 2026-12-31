/** [lld]
 * Owns: Safe slice, bounds and split operations.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import { Pair } from "../../tree/statement.js";
import type { Source } from "../frame/source.js";
import { type mut } from "@platform/core";
import type { Split } from "@core/bodies/statements";
import { type Event, type Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";

/** [lld] Fold the final generated numeric index home into this one projection when its bounds require no runtime test. Only an immediate, non-changing projection can consume this hold. Preserve any named place, dynamic check, second read, capture or address requirement. */
export function selector(frame: mut<Frame>, page: Source, use: Use, event: Event, index: ExpressionId): ExpressionId {
    design();
}

/** [lld] Read the BoundCheck from this event. Use its saved operands, measure a dynamic base once and route a failure through this event before indexing or splitting. */
export function bound(frame: mut<Frame>, page: Source, event: Event, base: ExpressionId): void {
    design();
}
/** [lld] Use the runtime split without a location argument. Pass slice results directly, including borrowed results of a nested call. Route failure at begin and bind the two disjoint parts only on success. */
export function split(frame: mut<Frame>, page: Source, row: Split<Use>, source: ExpressionId, at: ExpressionId): Pair {
    design();
}
