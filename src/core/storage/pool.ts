import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { move, type mut, type uint32 } from "../../platform/core.js";
import { Run } from "./run.js";

// Stores lists of identities of any row type. The run remembers the type.
export class Pool {
    private positions: Uint32Vector;

    constructor() { this.positions = new Uint32Vector(0xffff_ffff); }

    // Preserve the runs of a body while allowing the instance to append its own.
    copy(): Pool {
        let result = new Pool();
        for (let i: uint32 = 0; i < this.positions.count(); i += 1) result.positions.append(this.positions.at(i));
        return move(result);
    }

    // The same run in this pool.
    copyRun<Row>(this: mut<Pool>, other: Pool, run: Run<Row>): Run<Row> {
        const first = this.positions.count();
        for (let i: uint32 = 0; i < run.count; i += 1) this.positions.append(other.at(run, i).position);
        return new Run<Row>(first, run.count);
    }

    single<Row>(this: mut<Pool>, id: Id<Row>): Run<Row> {
        const first = this.positions.count();
        this.positions.append(id.position);
        return new Run<Row>(first, 1);
    }

    run<Row>(this: mut<Pool>, ids: IdList<Row>): Run<Row> {
        const first = this.positions.count();
        const count = ids.count();
        for (let position: uint32 = 0; position < count; position += 1) this.positions.append(ids.at(position).position);
        return new Run<Row>(first, count);
    }

    count(): uint32 { return this.positions.count(); }

    at<Row>(run: Run<Row>, position: uint32): Id<Row> { return new Id<Row>(this.positions.at(run.first + position)); }
}
