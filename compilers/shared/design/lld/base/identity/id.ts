/** [lld]
 * Data and work: `Id<Row>(position)` compares positions only in one row domain
 * Excludes: allocation and program provenance
 */

import { design } from "../../design.js";
import type { ImplicitlyCopyable, uint32 } from "../../platform/core.js";

export class Id<Row> implements ImplicitlyCopyable {
    readonly position: uint32;

    constructor(position: uint32) {
        this.position = position;
    }

    same(other: Id<Row>): boolean {
        design();
    }
}
