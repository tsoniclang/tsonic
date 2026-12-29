/** [lld]
 * Owns: For each row the calls of it, for the two solvers that go from a body to its callers
 */

import { design } from "../../design.js";
import type { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { type uint32 } from "../../platform/core.js";

export class Callers<Row> {
    constructor(rows: uint32, callees: IdList<Row>) {
        design();
    }

    of(row: Id<Row>): uint32 {
        design();
    }
    after(link: uint32): uint32 {
        design();
    }
}
