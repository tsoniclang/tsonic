/** [lld]
 * Data and work: Exact decimal digits for integer text and out-of-domain findings
 * Excludes: deciding the destination type
 */

import { design } from "../../design.js";
import type { NumericDomain } from "../../names/declarations/standard.js";
import type { NumericBits } from "../../platform/bits.js";
import { type owned } from "../../platform/core.js";
import { type Wide } from "../../platform/wide.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";

export function digitsOf(value: owned<Wide>): Uint32Vector {
    design();
}

export function whole(bits: NumericBits, domain: NumericDomain): string {
    design();
}
