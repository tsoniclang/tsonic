/** [lld] Keep a stable whole union reference at a local read binding whose suppliers all permit it. */
/** [lld] Let expression delivery select the representation of a saved initializer. Declare an ordinary local only when it returns a value. */
/** [lld] Evaluate the declared initializer once. For a proven initial read of a suitable place finish observation without copying. Keep the ordinary receive path otherwise. Honor handoff and completion on both paths. */
/** [lld]
 * Owns: Statements that contain no other statement.
 * Excludes: The statements with a body.
 * An evaluated saved value with automatic destruction and no further use is explicitly discarded. Leave planned ends to their actions.
 */

import { design } from "../../../design.js";
import { Evaluate, Declare, Offer } from "@core/bodies/statements";
import type { StatementRef } from "@core/bodies/structure";
import type { mut } from "@platform/core";
import type { Suspension, Use } from "@program/targets/control/events";
import type { Frame } from "../frame/frame.js";
import type { Reading } from "../frame/source.js";

/** [lld] Only a reachable direct declaration of an owner requiring a plan makes a standalone sequence keep its own suite.
 * The caller selects standalone children. This inspection never walks into a second scope.
 */
export function keepsBlock(reading: Reading, frame: Frame, id: StatementRef): boolean {
    design();
}

/** [lld] An initializer that stops, including a stopped result inside a typed prefix, has no binding or acquisition. Bind the delivered initializer once and start the duty at complete. Preserve an uninitialized declaration as a hole. Repack a narrower initializer to the declared sum before saving its owner or view. A selected local declaration in a step can span distinct native guards even if it is dead by the first suspension. Use the same lexical reserve at save for all declarations, including destructured parts. Keep initialization and ownership changes at their selected statement. Only selected fields survive a suspension. In a step, reserve an empty local Keep in the prefix for an uninitialized declaration shared by sibling guards. A guarded local likewise needs an empty container. Do not acquire a value or add a frame field for a hole. If the handoff and declaration name the same point, the declaration completes it once after saving. Distinct points each own their completion. At initialization use deliveredType so a save already holding an owned sum is transferred once. */
export function writeDeclare(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Declare<Use>): void {
    design();
}

/** [lld] Evaluate the use, keep effects and end a discarded owner at its selected departure. A materialized discard is already evaluated. Its selected cleanup owns consumption of the stored result. */
export function writeEvaluate(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Evaluate<Use>): void {
    design();
}

/** [lld] Evaluate and offer once. Keep the owner until acceptance. Use the paused close on rejection. Delegation is a shared traversal with this ordinary item offer. */
export function writeOffer(reading: Reading, frame: mut<Frame>, id: StatementRef, node: Offer<Use, Suspension>): void {
    design();
}
