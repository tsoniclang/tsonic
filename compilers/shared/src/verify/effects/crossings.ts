import { Arena } from "../../base/identity/arena.js";
import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { OperationId } from "../../core/operations/operation.js";
import { type mut, type uint32 } from "../../platform/core.js";
import { Crossing, type Entry } from "../state/entries.js";

// The grant identifies its input in this body. Demand a particular
// input at a particular wait only once, however many uses witness it.
export class Crossings {
    private grants: PairIndex;
    private pending: Arena<Crossing>;
    private needed: PairIndex;

    constructor() {
        this.grants = new PairIndex();
        this.pending = new Arena<Crossing>();
        this.needed = new PairIndex();
    }

    any(): boolean {
        return this.pending.count() !== 0;
    }

    note(this: mut<Crossings>, grant: Id<Entry>, cut: OperationId, input: uint32): Id<Crossing> {
        const known = this.grants.insert(grant.position, cut.position, this.pending.count());
        return known === null ? this.pending.add(new Crossing(cut, input)) : new Id<Crossing>(known);
    }

    require(this: mut<Crossings>, id: Id<Crossing>): void {
        const row = this.pending.at(id);
        this.needed.insert(row.input, row.cut.position, id.position);
    }

    count(): uint32 {
        return this.needed.count();
    }
    at(row: uint32): Crossing {
        return this.pending.at(new Id<Crossing>(this.needed.valueAt(row)));
    }
}
