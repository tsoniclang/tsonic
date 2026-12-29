/** [lld]
 * Owns: `Run<Row>` describes a range of identities in a pool
 * Excludes: storage of the list
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";

export class Run<Row> implements ImplicitlyCopyable {
    readonly first: uint32;
    readonly count: uint32;

    constructor(first: uint32, count: uint32) {
        design();
    }
}
