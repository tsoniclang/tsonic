/** [lld]
 * Owns: Common compiler indexing, matching and slicing of valid text
 * Does not: Choosing the host encoding
 */

import { design } from "../../design.js";
import { end } from "common:text";

export function validLabel(text: string): boolean {
    design();
}
export function unitLength(text: string): uint32 {
    design();
}

export function scalarAt(text: string, offset: uint32): uint32 | null {
    design();
}

export function sliceUnits(text: string, start: uint32, end: uint32): string | null {
    design();
}

export function startsAt(text: string, start: uint32, expected: string): boolean {
    design();
}

export function findUnits(text: string, part: string, start: uint32): uint32 | null {
    design();
}

export function lastUnits(text: string, part: string): uint32 | null {
    design();
}
