/** [lld]
 * Owns: The ordinary body of a copy that is made for a type: a loan of each live component, the call that was chosen
 *   for it, and the construction of the result
 * Excludes: Choosing how a component is copied
 */

import { design } from "../../design.js";
import type { BodyStamps } from "../../core/bodies/structure.js";
import { type Body } from "../../core/bodies/body.js";
import type { InstanceId } from "../../core/storage/key.js";
import type { Origin } from "../../core/storage/origin.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { type TypeId } from "../../types/rows/type-rows.js";

export interface Components {
    count(): uint32;
    type(position: uint32): TypeId;
    lent(position: uint32): boolean;
    target(position: uint32): InstanceId | null;
}

/** [lld]
 * Take a fresh stamp and preserve the requesting origin. Build an ordinary
 * sequence and return with one construction. For each live component create
 * a projection, its chosen call or copy, conversion if required, and install.
 * Record the point of each handoff and completed prefix before the next
 * field. Complete the receiver once, including for an empty structure.
 */
export function cloneBody(
    stamps: mut<BodyStamps>,
    origin: Origin,
    type: TypeId,
    parts: Components,
    logical: TypeId | null,
): Body {
    design();
}
