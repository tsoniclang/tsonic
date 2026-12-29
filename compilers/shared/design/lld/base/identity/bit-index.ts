/** [lld]
 * Data and work: One entry for each 64-bit pattern within a domain, found by its two halves
 * Excludes: What the pattern means
 */

import { design } from "../../design.js";
import type { NumericBits } from "../../platform/bits.js";
import type { mut, uint32 } from "../../platform/core.js";
import { PairIndex } from "./pair-index.js";

function intern(index: mut<PairIndex>, first: uint32, second: uint32): uint32 {
    design();
}

export class BitIndex {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }

    lookup(bits: NumericBits): uint32 | null {
        design();
    }

    intern(this: mut<BitIndex>, bits: NumericBits): uint32 {
        design();
    }
}
