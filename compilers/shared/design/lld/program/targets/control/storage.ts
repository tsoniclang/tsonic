/** [lld]
 * Owns: Prove whole backing, stable union arms and joint activation at one call from checked operations
 * Excludes: Moving a grant or promising a native address
 */

import { design } from "../../../design.js";
import { type Fillers } from "../../../core/bodies/fillers.js";
import type { Use, Verified } from "../../../core/bodies/verified.js";
import type { OperationId } from "../../../core/operations/operation.js";
import type { Block } from "../../../core/storage/block.js";
import { type PlaceId } from "../../../core/storage/place.js";
import { type uint32 } from "../../../platform/core.js";

export function wholeBacking(code: Verified, use: Use): PlaceId | null {
    design();
}

export function stableArm(code: Verified, block: Block, first: uint32, last: uint32): boolean {
    design();
}

export function jointActivation(
    code: Verified,
    fillers: Fillers,
    call: OperationId,
    left: uint32,
    right: uint32,
): boolean {
    design();
}
