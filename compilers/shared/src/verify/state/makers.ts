import { Id } from "../../base/identity/id.js";
import { Uint32Vector } from "../../base/identity/uint32-vector.js";
import { PairIndex } from "../../base/identity/pair-index.js";
import type { OperationId, OperationRow } from "../../core/operations/operation.js";
import type { RegionId } from "../../flow/regions.js";
import type { mut, uint32 } from "../../platform/core.js";
import type { Entry } from "./entries.js";
import type { SupportId, Supports } from "./supports.js";

// A witness follows the grant through each holder. Distinct acquisitions
// of the same region must not borrow each other's source locations.
export class Makers {
    private cuts: Witnesses;
    private known: Witnesses;
    private grants: PairIndex;

    constructor() {
        this.cuts = new Witnesses();
        this.known = new Witnesses();
        this.grants = new PairIndex();
    }

    private key(this: mut<Makers>, entry: Entry): uint32 {
        const grant = entry.status.grant;
        const next = this.grants.count();
        return this.grants.insert(entry.region.position, grant === null ? 0 : grant.position + 1, next) ?? next;
    }

    made(
        this: mut<Makers>,
        supports: Supports,
        cell: RegionId,
        support: SupportId,
        source: RegionId,
        by: OperationId,
    ): void {
        for (let position: uint32 = 0; position < supports.entryCount(support); position += 1) {
            const key = this.key(supports.entryAt(support, position));
            const inner = this.known.lookup(source.position, key);
            this.known.record(cell.position, key, inner ?? by.position);
        }
    }

    // Lending the payload changes the grant, but its acquisition
    // is still the arm that supplied the original place.
    inherit(this: mut<Makers>, cell: RegionId, entry: Entry, source: RegionId, parent: Entry): void {
        const prior = this.key(parent);
        const maker = this.known.lookup(source.position, prior);
        if (maker === null) {
            return;
        }
        const key = this.key(entry);
        this.known.record(cell.position, key, maker);
    }

    broken(this: mut<Makers>, cell: RegionId, operation: uint32, entry: Entry): void {
        // Unpin knows the precise destination. A pin cannot be transferred.
        if (entry.access.pins) {
            return;
        }
        const key = this.key(entry);
        // A parent grant can break in its original temporary, before
        // any transfer has copied a witness into this holder.
        const grant = entry.status.grant;
        const maker = this.known.lookup(cell.position, key) ?? (grant === null ? null : grant.position);
        if (maker !== null) {
            this.cuts.record(cell.position, operation, maker);
        }
    }

    maker(cell: RegionId, broken: OperationId): OperationId | null {
        const by = this.cuts.lookup(cell.position, broken.position);
        return by === null ? null : new Id<OperationRow>(by);
    }
}

// A repeated visit chooses the earliest source in operation order.
class Witnesses {
    private keys: PairIndex;
    private sources: Uint32Vector;

    constructor() {
        this.keys = new PairIndex();
        this.sources = new Uint32Vector(0xffff_ffff);
    }

    lookup(cell: uint32, cause: uint32): uint32 | null {
        const at = this.keys.lookup(cell, cause);
        return at === null ? null : this.sources.at(at);
    }

    record(this: mut<Witnesses>, cell: uint32, cause: uint32, maker: uint32): void {
        const at = this.keys.insert(cell, cause, this.sources.count());
        if (at === null) {
            this.sources.append(maker);
        } else if (this.sources.at(at) > maker) {
            this.sources.replace(at, maker);
        }
    }
}
