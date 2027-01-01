/** [lld]
 * Owns: Validate control destinations, pending transfers, installations and cleanup outcomes in context
 * Each release has a referring RunEnd. Multiple departures may share work.
 * Excludes: Constructing routes
 */

import { design } from "../../design.js";
import { Possible, type Route, type Start } from "../../core/bodies/release.js";
import type { Verified } from "../../core/bodies/verified.js";
import { Blocks } from "./evidence.js";
import type { OperationId } from "../../core/operations/operation.js";

export function validInstall(checked: Verified, write: OperationId, route: Route): boolean {
    design();
}

export function validFailure(closing: boolean, route: Route): boolean {
    design();
}

export function validPair(route: Route): boolean {
    design();
}

export function validContext(checked: Verified, blocks: Blocks, start: Start, answer: Possible): boolean {
    design();
}

/** [lld]
 * A completed operation proceeds normally to its exact next sibling
 * or the structured destination of its enclosing block. Reject a Leave
 * on this edge. A break or continue must use its own left edge even
 * when no work separates it from the destination. Emission relies on
 * this distinction when crediting ordinary sequential completion.
 */
export function validDepartures(checked: Verified): boolean {
    design();
}
