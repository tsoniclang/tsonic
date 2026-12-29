/** [lld]
 * Owns: `Block`: operations in order
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";

export class Block implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        design();
    }
}
