/** [lld]
 * Data and work: Radix digits, separators, fractions and exponents
 * Excludes: rounding
 */

import { design } from "../../design.js";
import type { SourceCursor } from "../../source/cursor.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { SourceText } from "../../platform/text.js";

export function floatingToken(source: SourceText, cursor: mut<SourceCursor>, first: uint32): boolean | null {
    design();
}
