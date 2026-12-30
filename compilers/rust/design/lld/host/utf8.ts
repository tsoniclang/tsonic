/** [lld]
 * Owns: Rust host support for utf8.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../design.js";
import { Choice } from "./choice.js";
import type { InputBytes } from "./input.js";
import { SourceText } from "./text.js";

export function decodeSource(bytes: InputBytes, byteLimit: uint32): Choice<SourceText, boolean> {
    design();
}
