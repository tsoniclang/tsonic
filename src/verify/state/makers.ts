import { Id } from "../../base/identity/id.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { RegionId } from "../../flow/regions.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { SupportId, Supports } from "./supports.js";

// Which operation has made the loan of a region in a cell, if several could, and which of them an access has broken.
export class Makers {
    private cuts: PairIndex;
    private known: PairIndex;

    constructor() {
        this.cuts = new PairIndex();
        this.known = new PairIndex();
    }

    // One arm of a choice stores its loan in the cell. The arm can be a choice again: `source` is its cell.
    made(this: mut<Makers>, supports: Supports, cell: RegionId, support: SupportId, source: RegionId, by: OperationId): void {
        for (let position: uint32 = 0; position < supports.entryCount(support); position += 1) {
            const region = supports.entryAt(support, position).region.position;
            const inner = this.known.lookup(source.position, region);
            this.known.insert(cell.position, region, inner === null ? by.position : inner);
        }
    }

    // The operation has broken the loan of this region in the cell.
    broken(this: mut<Makers>, cell: RegionId, operation: uint32, region: RegionId): void {
        this.cuts.insert(cell.position, operation, region.position);
    }

    // What made the loan that the operation has broken. Null if the cell has only one source.
    maker(cell: RegionId, broken: OperationId): OperationId | null {
        const region = this.cuts.lookup(cell.position, broken.position);
        if (region === null) return null;
        const by = this.known.lookup(cell.position, region);
        return by === null ? null : new Id<OperationRow>(by);
    }
}
