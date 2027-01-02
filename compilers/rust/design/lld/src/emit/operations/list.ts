import type { ExpressionRef } from "@core/bodies/structure";
/** [lld]
 * Preserve symbolic operands on both sides of a bound. Evaluate the index first.
 * Owns: Safe slice, bounds and split operations.
 * For one immediate checked read, route the result of the inline safe slice lookup at the selected event. Preserve the length limit for all elements including zero-sized values.
 * Choose the measured expression once from the selected length form.
 * On slice operations all integer inputs are u32. Pass this constraint to literal printing.
 * Excludes: Visiting operands or recovering a shared decision.
 */

import { design } from "../../../design.js";
import { Pair } from "../../tree/statement.js";
import type { Source } from "../frame/source.js";
import { type mut } from "@platform/core";
import type { Projection } from "@core/bodies/expressions";
import type { Split } from "@core/bodies/statements";
import { type Event, type Use } from "@program/targets/control/events";
import type { ExpressionId, Frame } from "../frame/frame.js";

/** [lld] Read through one checked address for a measured length. Convert the bounds error at the failure edge. An unchecked or proven projection keeps a plain subscript. Consume an adjacent numeric save only at its unique use. */
export function element(
    frame: mut<Frame>,
    page: Source,
    node: Projection<Use>,
    use: Use,
    operands: ElementOperands,
): ExpressionId {
    design();
}

/** [lld] Read the BoundCheck from this event. Use its saved operands, measure a dynamic base once and route a failure through this event before indexing or splitting.
 * A split and a bounds check have the same result convention. A runtime check
 * without a failure edge must still run. Unwrap that verified success locally.
 * Use propagation only for direct failure, otherwise emit the selected transfer. */
export function bound(frame: mut<Frame>, page: Source, event: Event, base: ExpressionId): void {
    design();
}
/** [lld] Use the runtime split without a location argument. Pass slice results directly, including borrowed results of a nested call. Route failure at begin and bind the two disjoint parts only on success. */
export function split(frame: mut<Frame>, page: Source, row: Split<Use>, source: ExpressionId, at: ExpressionId): Pair {
    design();
}

/** [lld] The two native operands in evaluation order at an element projection. */
export class ElementOperands {
    /** [lld] Selected list, array or slice place. */
    readonly base: ExpressionId;
    /** [lld] Observed selector at this operation. */
    readonly index: ExpressionId;
    constructor(base: ExpressionId, index: ExpressionId) {
        design();
    }
}

/** [lld] Return the exact base of a field chain terminating in a copy or immediate reading loan. Stop at any other projection or selection requiring storage. */
export function readBase(frame: Frame, node: Projection<Use>, use: Use): ExpressionRef | null {
    design();
}
