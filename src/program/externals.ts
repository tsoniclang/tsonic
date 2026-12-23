import { Table } from "../base/table.js";
import { PairIndex } from "../base/pair-index.js";
import { Id } from "../base/id.js";
import { type ExternalId, ExternalKey } from "../core/key.js";
import type { DeclarationId } from "../names/declaration.js";
import type { mut, uint32 } from "../platform/core.js";

// The external operations that bodies use, in the order of first use.
export class Externals {
    private known: PairIndex;
    private keys: Table<ExternalKey, ExternalKey>;

    constructor() {
        this.known = new PairIndex();
        this.keys = new Table<ExternalKey, ExternalKey>();
    }

    count(): uint32 { return this.keys.count(); }
    at(id: ExternalId): DeclarationId { return this.keys.at(id).declaration; }

    intern(this: mut<Externals>, declaration: DeclarationId): ExternalId {
        const next = this.keys.count();
        const known = this.known.insert(declaration.position, 0, next);
        if (known !== null) return new Id<ExternalKey>(known);
        this.keys.append(new ExternalKey(declaration));
        return new Id<ExternalKey>(next);
    }
}
