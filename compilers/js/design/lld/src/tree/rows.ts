import { design } from "../../design.js";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import type { ImplicitlyCopyable, mut, origins, uint32 } from "@platform/core";
import { Run } from "./run.js";

export class Rows<Row extends ImplicitlyCopyable> {
    constructor() {
        design();
    }

    count(): uint32 {
        design();
    }
    add(this: mut<Rows<Row>>, row: Row): Id<Row> {
        design();
    }
    /** [lld] Return whether the reserved position still awaits completion without reading its value. */
    reserved(id: Id<Row>): boolean {
        design();
    }

    /** [lld] Allocate a unique position before writing its nested function. */
    reserve(this: mut<Rows<Row>>): Id<Row> {
        design();
    }

    /** [lld] Fill an outstanding reservation exactly once. Reject a foreign or already complete position. */
    complete(this: mut<Rows<Row>>, id: Id<Row>, row: Row): void {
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
