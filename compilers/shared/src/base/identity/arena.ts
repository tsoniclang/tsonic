import { move, type borrow, type mut, type origins, type owned, type uint32 } from "../../platform/core.js";
import { appendRow, createList, popRow, rowAt, rowCount, type List } from "../../platform/list.js";
import { Id } from "./id.js";

// Published identities stay valid for the lifetime of the arena.
export class Arena<Row> {
    private rows: List<Row>;

    constructor() {
        this.rows = createList<Row>();
    }

    count(): uint32 {
        return rowCount(this.rows);
    }

    add(this: mut<Arena<Row>>, row: owned<Row>): Id<Row> {
        const position = rowCount(this.rows);
        appendRow(this.rows, move(row));
        return new Id<Row>(position);
    }

    // Only the unpublished suffix of a speculative pass may be discarded.
    pop(this: mut<Arena<Row>>): origins<Row, this> {
        return popRow(this.rows);
    }

    at(id: Id<Row>): borrow<Row, this> {
        return rowAt(this.rows, id.position);
    }
}
