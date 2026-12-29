/** [lld]
 * Data and work: Compare two texts by the numbers of their characters. Every order that a caller sees uses it: that of
 *   module keys and that of wanted names
 * Excludes: an order for people
 */

import { design } from "../../design.js";
import type { int32 } from "../../platform/core.js";

export function compareScalars(left: string, right: string): int32 {
    design();
}
