/** [lld]
 * Data and work: finding a character in a table of characters that is a text with rows of one width
 * Excludes: what a table says
 */

import { design } from "../../design.js";
import { type uint32 } from "../../platform/core.js";

export function numberAt(rows: string, start: uint32, count: uint32): uint32 {
    design();
}

export function rowOf(rows: string, width: uint32, scalar: uint32): uint32 | null {
    design();
}

export function has(rows: string, scalar: uint32): boolean {
    design();
}
