/** [lld]
 * Owns: the new names of a pattern, without those inside a default
 * Excludes: what they mean
 */

import { design } from "../../design.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { type uint32 } from "../../platform/core.js";
import type { ParsedFile } from "../events/file.js";

export function patternNames(file: ParsedFile, root: uint32): Uint32Vector {
    design();
}
