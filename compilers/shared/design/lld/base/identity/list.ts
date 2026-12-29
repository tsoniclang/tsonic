/** [lld]
 * Data and work: `IdList<Row>` stores an ordered run of positions
 * Excludes: mixing domains
 */

import { design } from "../../design.js";
import type { mut, uint32 } from "../../platform/core.js";
import { Id } from "./id.js";

export class IdList<Row> {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    at(position: uint32): Id<Row> {
        design();
    }
    pop(this: mut<IdList<Row>>): Id<Row> {
        design();
    }
    append(this: mut<IdList<Row>>, id: Id<Row>): void {
        design();
    }
    replace(this: mut<IdList<Row>>, position: uint32, id: Id<Row>): void {
        design();
    }
    clear(this: mut<IdList<Row>>): void {
        design();
    }
    truncate(this: mut<IdList<Row>>, count: uint32): void {
        design();
    }
    reverse(this: mut<IdList<Row>>): void {
        design();
    }

    reverseFrom(this: mut<IdList<Row>>, start: uint32): void {
        design();
    }
}
