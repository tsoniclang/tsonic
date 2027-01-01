/** [lld]
 * Owns: Rows of one type with lists of them.
 * Excludes: Source semantics or an executable copy of shared instructions.
 */

import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { ImplicitlyCopyable, mut, origins, owned, uint32 } from "@platform/core";
import { Run } from "./run.js";

export class Rows<Row extends ImplicitlyCopyable> {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    /** [lld] Transfer a row directly to its single home in the list. */
    add(this: mut<Rows<Row>>, row: owned<Row>): Id<Row> {
        design();
    }
    /** [lld] Put another row at a place that exists. Only frame/arms uses it, for the row that selects a held arm. */
    replace(this: mut<Rows<Row>>, id: Id<Row>, row: Row): void {
        design();
    }
    at(id: Id<Row>): origins<Row, this> {
        design();
    }
    row(position: uint32): origins<Row, this> {
        design();
    }

    run(this: mut<Rows<Row>>, ids: IdList<Row>): Run<Row> {
        design();
    }

    item(run: Run<Row>, position: uint32): Id<Row> {
        design();
    }
}
