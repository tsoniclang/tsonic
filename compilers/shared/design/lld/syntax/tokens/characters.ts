/** [lld]
 * Data and work: Which characters begin a name or stand in one
 * Excludes: the table
 */

import { design } from "../../design.js";
import type { uint32 } from "../../platform/core.js";

export function decimal(scalar: uint32 | null): boolean {
    design();
}

export function identifierStart(scalar: uint32): boolean {
    design();
}

export function identifierPart(scalar: uint32): boolean {
    design();
}
