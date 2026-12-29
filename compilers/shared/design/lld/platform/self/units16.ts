/** [lld]
 * Owns: Map a UTF-16 position to a character boundary and back
 * Does not: Text algorithms
 */

import { design } from "../../design.js";
import { type Position } from "common:text";

export function atUnit(text: string, offset: uint32): Position | null {
    design();
}
export function unitOffset(text: string, at: Position): uint32 {
    design();
}
