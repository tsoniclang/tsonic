/** [lld]
 * For an unchecked masked selector require a unique uint32 arithmetic producer, a literal mask proving the actual fixed extent and dominance of every consuming operation. Reject any other unproved index.
 * Owns: Check element proofs against the closed collection, index and control path
 * Excludes: Choosing where to emit a check
 */

import { design } from "../../design.js";
import type { Body } from "../../core/bodies/body.js";
import type { Program } from "../rows/program.js";

export function validPlaces(program: Program, body: Body): boolean {
    design();
}
