import type { owned } from "@platform/core";
/** [lld] Accept a row by value for insertion and transfer it into the arena. Reading a row still borrows it. */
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
    add(this: mut<Rows<Row>>, row: owned<Row>): Id<Row> {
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
