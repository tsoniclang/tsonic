/** [lld]
 * Owns: A Rust item or field attribute.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import type { owned, ImplicitlyCopyable, uint32 } from "@platform/core";

export class Mark implements ImplicitlyCopyable {
    readonly name: string;
    readonly text: string;
    readonly bytes: uint32;
    readonly field: uint32 | null;

    constructor(name: owned<string>, text: owned<string>, bytes: uint32, field: uint32 | null) {
        design();
    }
}
