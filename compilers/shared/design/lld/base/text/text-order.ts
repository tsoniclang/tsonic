/** [lld]
 * Data and work: Compare two texts by the numbers of their characters. Every order that a caller sees uses it: that of
 *   module keys and that of wanted names
 * Excludes: an order for people
 */

import { design } from "../../design.js";
import type { int32, uint32 } from "../../platform/core.js";

export function commonUnits(left: string, start: uint32, right: string): uint32 {
    design();
}

export function orderAt(left: string, right: string, place: uint32): int32 {
    design();
}

export function compareScalars(left: string, right: string): int32 {
    design();
}
