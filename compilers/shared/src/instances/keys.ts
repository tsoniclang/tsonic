import { Arena } from "../base/identity/arena.js";
import { Id } from "../base/identity/id.js";
import { PairIndex } from "../base/identity/pair-index.js";
import { type InstanceId, InstanceKey } from "../core/storage/key.js";
import { type borrow, type mut, type uint32 } from "../platform/core.js";

// A family is one callable declaration at one applied receiver. Zero denotes no receiver. If a call gives it arrows as an AST,
// each such call is a family of its own.
function receiver(key: InstanceKey): uint32 {
    return key.owner === null ? 0 : key.owner.position + 1;
}

// A made body has a family of its own for each closed owner.
function definitionOf(key: InstanceKey): uint32 {
    return key.made() ? 0 : key.declaration().position + 1;
}

// Each table owns its ids. The argument domain is already interned by Types, including kind and static inputs.
export class Keys {
    private families: PairIndex;
    // From a family and the complete ordered quotation arguments.
    private quoted: PairIndex;
    private instances: PairIndex;
    private order: Arena<InstanceKey>;

    constructor() {
        this.families = new PairIndex();
        this.quoted = new PairIndex();
        this.instances = new PairIndex();
        this.order = new Arena<InstanceKey>();
    }

    count(): uint32 {
        return this.order.count();
    }

    at(position: uint32): borrow<InstanceKey, this> {
        return this.order.at(new Id<InstanceKey>(position));
    }

    lookup(key: InstanceKey): InstanceId | null {
        const quotes = key.quotes;
        const definition = this.families.lookup(definitionOf(key), receiver(key));
        const family =
            definition === null || quotes === null ? definition : this.quoted.lookup(definition, quotes.first);
        if (family === null) {
            return null;
        }
        const position = this.instances.lookup(family, key.actuals.domain);
        return position === null ? null : new Id<InstanceKey>(position);
    }

    // A private request has its own body but no callable key in the application index.
    fragment(this: mut<Keys>, key: InstanceKey): InstanceId {
        return this.order.add(key);
    }

    private family(this: mut<Keys>, key: InstanceKey): uint32 {
        const quotes = key.quotes;
        const next = this.families.count() + this.quoted.count();
        const definition = this.families.insert(definitionOf(key), receiver(key), next) ?? next;
        if (quotes === null) {
            return definition;
        }
        const inner = this.families.count() + this.quoted.count();
        return this.quoted.insert(definition, quotes.first, inner) ?? inner;
    }

    intern(this: mut<Keys>, key: InstanceKey): InstanceId {
        const family = this.family(key);
        const position = this.order.count();
        const known = this.instances.insert(family, key.actuals.domain, position);
        if (known !== null) {
            return new Id<InstanceKey>(known);
        }
        return this.order.add(key);
    }
}
