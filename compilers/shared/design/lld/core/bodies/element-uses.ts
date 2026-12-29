/** [lld]
 * Owns: the one access that directly follows its bound, for a target that joins both
 * Excludes: how a target writes it
 */

import { design } from "../../design.js";
import { type uint32 } from "../../platform/core.js";
import type { OperationId } from "../operations/operation.js";
import type { Block } from "../storage/block.js";
import type { Verified } from "./verified.js";

export class ElementUses {
    constructor(code: Verified) {
        design();
    }

    following(code: Verified, block: Block, position: uint32, test: boolean): OperationId | null {
        design();
    }
}
