import { appendRow, createList, type List, replaceRow, rowAt, rowCount } from "@platform/list";
import { Error } from "@platform/core";
import { Id } from "@base/identity/id";
import type { IdList } from "@base/identity/list";
import { Uint32Vector } from "@base/identity/uint32-vector";
import type { ImplicitlyCopyable, mut, origins, uint32 } from "@platform/core";
import { Run } from "./run.js";

// All rows of one type in a tree, and the pool for lists of them. Rows are small values, so reading one copies it.
export class Rows<Row extends ImplicitlyCopyable> {
    private rows: List<Row | null>;
    private pool: Uint32Vector;

    constructor() {
        this.rows = createList<Row | null>();
        this.pool = new Uint32Vector(0xffff_ffff);
    }

    count(): uint32 {
        return rowCount(this.rows);
    }
    add(this: mut<Rows<Row>>, row: Row): Id<Row> {
        const id = new Id<Row>(rowCount(this.rows));
        appendRow<Row | null>(this.rows, row);
        return id;
    }

    reserved(id: Id<Row>): boolean {
        return rowAt(this.rows, id.position) === null;
    }

    reserve(this: mut<Rows<Row>>): Id<Row> {
        const id = new Id<Row>(rowCount(this.rows));
        appendRow<Row | null>(this.rows, null);
        return id;
    }

    complete(this: mut<Rows<Row>>, id: Id<Row>, row: Row): void {
        if (id.position >= rowCount(this.rows) || rowAt(this.rows, id.position) !== null) {
            throw new Error("Invalid native row reservation");
        }
        replaceRow<Row | null>(this.rows, id.position, row);
    }

    at(id: Id<Row>): origins<Row, this> {
        return this.row(id.position);
    }
    row(position: uint32): origins<Row, this> {
        const value = rowAt(this.rows, position);
        if (value === null) {
            throw new Error("Incomplete native function expression");
        }
        return value;
    }

    run(this: mut<Rows<Row>>, ids: IdList<Row>): Run<Row> {
        const first = this.pool.count();
        const count = ids.count();
        for (let position: uint32 = 0; position < count; position += 1) {
            this.pool.append(ids.at(position).position);
        }
        return new Run<Row>(first, count);
    }

    item(run: Run<Row>, position: uint32): Id<Row> {
        return new Id<Row>(this.pool.at(run.first + position));
    }
}
