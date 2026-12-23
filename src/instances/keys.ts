import { Arena } from "../base/arena.js";
import { Id } from "../base/id.js";
import { PairIndex } from "../base/pair-index.js";
import { type InstanceId, InstanceKey } from "../core/key.js";
import { type mut, type uint32 } from "../platform/core.js";

// A family is one callable declaration at one applied receiver. Zero denotes no receiver.
function receiver(key: InstanceKey): uint32 {
    return key.owner === null ? 0 : key.owner.position + 1;
}

// Each table owns its ids. The argument domain is already interned by Types, including kind and static inputs.
export class Keys {
    private families: PairIndex;
    private instances: PairIndex;
    private order: Arena<InstanceKey>;

    constructor() {
        this.families = new PairIndex();
        this.instances = new PairIndex();
        this.order = new Arena<InstanceKey>();
    }

    count(): uint32 { return this.order.count(); }

    at(position: uint32): InstanceKey { return this.order.at(new Id<InstanceKey>(position)); }

    lookup(key: InstanceKey): InstanceId | null {
        const family = this.families.lookup(key.declaration.position, receiver(key));
        if (family === null) return null;
        const position = this.instances.lookup(family, key.actuals.domain);
        return position === null ? null : new Id<InstanceKey>(position);
    }

    // A private request has its own body but no callable key in the application index.
    fragment(this: mut<Keys>, key: InstanceKey): InstanceId { return this.order.add(key); }

    intern(this: mut<Keys>, key: InstanceKey): InstanceId {
        const next = this.families.count();
        const family = this.families.insert(key.declaration.position, receiver(key), next) ?? next;
        const position = this.order.count();
        const known = this.instances.insert(family, key.actuals.domain, position);
        if (known !== null) return new Id<InstanceKey>(known);
        return this.order.add(key);
    }
}
