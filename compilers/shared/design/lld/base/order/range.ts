/** [lld]
 * Data and work: Check a slice without overflowing its end
 * Excludes: allocation
 */

import { design } from "../../design.js";
import type { uint32 } from "../../platform/core.js";

export function fits(start: uint32, width: uint32, length: uint32): boolean {
    design();
}
