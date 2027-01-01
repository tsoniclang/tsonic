/** [lld]
 * Owns: Rust host support for words.
 * Both word products retain the low 32 bits in every build profile. Combine them with XOR and fold the upper half.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";

export function hashPair(left: uint32, right: uint32): uint32 {
    design();
}
