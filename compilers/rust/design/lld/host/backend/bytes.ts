/** [lld]
 * Owns: Rust target support for bytes.
 * Excludes: Visiting executable bodies.
 */

import { design } from "../../design.js";
import { InputBytes } from "@platform/input";

export function input(content: owned<uint8[]>): InputBytes {
    design();
}
