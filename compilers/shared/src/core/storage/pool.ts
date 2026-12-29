import { Id } from "../../base/identity/id.js";
import type { IdList } from "../../base/identity/list.js";
import { fits } from "../../base/order/range.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { Error, move, type mut, type uint32 } from "../../platform/core.js";
import { Run } from "./run.js";

// Stores lists of identities of any row type. The run remembers the type.
export class Pool<Family> {
    private positions: Uint32Vector;

    constructor() {
        this.positions = new Uint32Vector(0xffff_ffff);
    }

    // Preserve the runs of a body while allowing the instance to append its own.
    copy(): Pool<Family> {
        let result = new Pool<Family>();
        for (let i: uint32 = 0; i < this.positions.count(); i += 1) {
            result.positions.append(this.positions.at(i));
        }
        return move(result);
    }

    // The same run in this pool.
    copyRun<Row, Source>(this: mut<Pool<Family>>, other: Pool<Source>, run: Run<Row, Source>): Run<Row, Family> {
        other.check(run);
        const first = this.positions.count();
        for (let i: uint32 = 0; i < run.count; i += 1) {
            this.positions.append(other.positions.at(run.first + i));
        }
        return new Run<Row, Family>(first, run.count);
    }

    single<Row>(this: mut<Pool<Family>>, id: Id<Row>): Run<Row, Family> {
        const first = this.positions.count();
        this.positions.append(id.position);
        return new Run<Row, Family>(first, 1);
    }

    run<Row>(this: mut<Pool<Family>>, ids: IdList<Row>): Run<Row, Family> {
        const first = this.positions.count();
        const count = ids.count();
        for (let position: uint32 = 0; position < count; position += 1) {
            this.positions.append(ids.at(position).position);
        }
        return new Run<Row, Family>(first, count);
    }

    count(): uint32 {
        return this.positions.count();
    }

    private check<Row>(run: Run<Row, Family>): void {
        if (!fits(run.first, run.count, this.positions.count())) {
            throw new Error("Identity run exceeds pool bounds");
        }
    }

    at<Row>(run: Run<Row, Family>, position: uint32): Id<Row> {
        this.check(run);
        if (position >= run.count) {
            throw new Error("Position outside the identity run");
        }
        return new Id<Row>(this.positions.at(run.first + position));
    }
}
