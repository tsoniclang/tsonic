/** [lld]
 * Data and work: Stable index merge, ties retain input order
 * Excludes: moving input rows
 */

import { design } from "../../design.js";
import type { int32, uint32 } from "../../platform/core.js";

type Compare = (first: uint32, second: uint32) => int32;

export function nextMergeWidth(width: uint32, count: uint32): uint32 {
    design();
}

export class OrderedPositions {
    constructor(count: uint32, compare: Compare) {
        design();
    }

    count(): uint32 {
        design();
    }

    at(index: uint32): uint32 {
        design();
    }
}
