import { Table } from "../base/table.js";
import { PairIndex } from "../base/pair-index.js";
import { Id } from "../base/id.js";
import { type ExternalId, ExternalKey } from "../core/key.js";
import type { DeclarationId } from "../names/declaration.js";
import type { ExternalSlot } from "../syntax/external-slot.js";
import { Error, type mut, type uint32 } from "../platform/core.js";

// The external operations that bodies use, in the order of first use.
export class Externals {
    private known: PairIndex;
    private keys: Table<ExternalKey, ExternalKey>;
    private slots: Table<ExternalKey, ExternalSlot>;

    constructor() {
        this.known = new PairIndex();
        this.keys = new Table<ExternalKey, ExternalKey>();
        this.slots = new Table<ExternalKey, ExternalSlot>();
    }

    count(): uint32 { return this.keys.count(); }
    at(id: ExternalId): DeclarationId { return this.keys.at(id).declaration; }

    // Where its contract is.
    slot(id: ExternalId): ExternalSlot { return this.slots.at(id); }

    lookup(declaration: DeclarationId): ExternalId {
        const position = this.known.lookup(declaration.position, 0);
        if (position === null) throw new Error("External operation was not reserved");
        return new Id<ExternalKey>(position);
    }

    intern(this: mut<Externals>, declaration: DeclarationId, slot: ExternalSlot): ExternalId {
        const next = this.keys.count();
        const known = this.known.insert(declaration.position, 0, next);
        if (known !== null) return new Id<ExternalKey>(known);
        this.keys.append(new ExternalKey(declaration));
        this.slots.append(slot);
        return new Id<ExternalKey>(next);
    }
}
