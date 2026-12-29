/** [lld]
 * Owns: evidence for pattern deliveries, cursor acquisition and replacement of stored values.
 * Excludes: establishing parentage or replaying control flow.
 */
import { design } from "../../design.js";
import type { Uint32Vector } from "../../base/identity/uint32-vector.js";
import type { PointUses } from "../../core/bodies/uses.js";
import type { Verified } from "../../core/bodies/verified.js";
import type { mut } from "../../platform/core.js";

/** [lld]
 * Match every staged pattern to its exact count, named element, local
 * and acquisition. Verify the retained cursor and exhaustion branch.
 * Link saved operands to the observation at their destination. Mark
 * only the writing arm of a conditional store for the block walk.
 */
export function validDeliveries(code: Verified, points: PointUses, writing: mut<Uint32Vector>): boolean {
    design();
}
