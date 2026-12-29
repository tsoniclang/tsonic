/** [lld]
 * Owns: Selected computation to core
 * Excludes: Choosing a domain
 */

import { design } from "../../design.js";
import type { Taken } from "../../core/storage/place.js";
import type { Viewed } from "../places/transfers.js";
import { type mut } from "../../platform/core.js";
import { type TypedExpression } from "../../typing/rows/expressions.js";
import type { Frame } from "../frame/frame.js";

/** [lld] Return the result together with the actual computation or conversion point. */
export function unary(frame: mut<Frame>, row: TypedExpression, value: Taken | null): Viewed | null {
    design();
}

/** [lld]
 * Record the selected width, arithmetic policy or comparison subject.
 * Return the actual computation point with the result slot.
 * An open calculation retains its operands and open operation for closure.
 */
export function binary(
    frame: mut<Frame>,
    row: TypedExpression,
    left: Taken | null,
    right: Taken | null,
): Viewed | null {
    design();
}
