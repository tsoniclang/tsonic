import { Table } from "../../base/identity/table.js";
import { Id } from "../../base/identity/id.js";
import { type ExternalId, type ExternalKey, type InstanceKey } from "../../core/storage/key.js";
import { Keys } from "../../instances/keys.js";
import { type borrow, Error, move, type mut, type owned, type uint32 } from "../../platform/core.js";
import type { CallableHeader } from "../../signatures/types/publication.js";
import type { ExternalRules } from "../../source/external.js";

// The external operations that bodies use, each with its type arguments, in the order of first use.
export class Externals {
    private keys: Keys;
    private headers: Table<ExternalKey, CallableHeader>;
    private contracts: Table<ExternalKey, ExternalRules>;

    constructor() {
        this.keys = new Keys();
        this.headers = new Table<ExternalKey, CallableHeader>();
        this.contracts = new Table<ExternalKey, ExternalRules>();
    }

    count(): uint32 {
        return this.keys.count();
    }
    at(id: ExternalId): borrow<InstanceKey, this> {
        return this.keys.at(id.position);
    }

    // The signature and the contract have the type arguments in them.
    header(id: ExternalId): borrow<CallableHeader, this> {
        return this.headers.at(id);
    }
    rules(id: owned<ExternalId>): borrow<ExternalRules> {
        return this.contracts.at(id);
    }

    find(key: InstanceKey): ExternalId | null {
        const id = this.keys.lookup(key);
        return id === null ? null : new Id<ExternalKey>(id.position);
    }

    lookup(key: InstanceKey): ExternalId {
        const id = this.find(key);
        if (id === null) {
            throw new Error("External operation was not reserved");
        }
        return id;
    }

    intern(this: mut<Externals>, key: InstanceKey, header: CallableHeader, rules: ExternalRules): ExternalId {
        const count = this.keys.count();
        const id = this.keys.intern(key);
        if (this.keys.count() !== count) {
            this.headers.append(header);
            const copy = rules.copied();
            this.contracts.append(move(copy));
        }
        return new Id<ExternalKey>(id.position);
    }
}
