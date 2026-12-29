/** [lld]
 * Owns: A list in the pool of one row type.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "@platform/core";

export class Run<Row> implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        design();
    }
}
