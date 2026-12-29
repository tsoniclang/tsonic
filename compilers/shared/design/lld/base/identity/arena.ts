/** [lld]
 * Data and work: `Arena<Row>` owns rows, `add(owned row)` returns its id, `at(id)` borrows the row
 * Excludes: replacement
 */

import { design } from "../../design.js";
import { type borrow, type mut, type origins, type owned, type uint32 } from "../../platform/core.js";
import { Id } from "./id.js";

export class Arena<Row> {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }

    add(this: mut<Arena<Row>>, row: owned<Row>): Id<Row> {
        design();
    }

    pop(this: mut<Arena<Row>>): origins<Row, this> {
        design();
    }

    at(id: Id<Row>): borrow<Row, this> {
        design();
    }
}
