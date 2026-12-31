import { base } from "lang:comptime";
import { Key, hash, keyed, Integers } from "./hash";
import { seed } from "./seed";
import { Rows, Placement } from "./rows";

export { hash } from "./hash";
export type { Key, Integers } from "./hash";

function mixed(key: string, salt: uint64): uint32 {
    return keyed(key, salt);
}
function mixed(key: boolean, salt: uint64): uint32 {
    return hash(key);
}
function mixed<I extends Integers>(key: I, salt: uint64): uint32 {
    return hash(key);
}

export class KeyIndex<K extends Key> {
    private readonly salt: uint64;
    private heads: uint32[];
    private size: uint32;

    constructor() {
        this.salt = seed();
        this.heads = [];
        this.size = 0;
    }

    len(): uint32 {
        return this.size;
    }

    hashOf(key: K): uint32 {
        return mixed(base(key), this.salt);
    }

    find<V>(key: K, h: uint32, rows: Rows<K, V>): uint32 | null {
        if (this.size === 0) {
            return null;
        }
        let link = this.heads[h & (this.heads.len() - 1)];
        while (link !== 0) {
            if (rows.hash(link) === h && rows.row(link).key === key) {
                return link;
            }
            link = rows.chain(link);
        }
        return null;
    }

    reserve<V>(this: mut<KeyIndex<K>>, needed: uint32, rows: mut<Rows<K, V>>): void {
        // The largest power of two has at most two entries per head on
        // average even at the maximum possible uint32 element count.
        if (needed <= this.heads.len() || this.heads.len() === 2147483648) {
            return;
        }
        let n: uint32 = 8;
        while (n < needed && n < 2147483648) {
            n *= 2;
        }
        let heads: uint32[] = [];
        heads.resize(n, 0);
        let link = rows.first();
        while (link !== 0) {
            const at = rows.hash(link) & (n - 1);
            rows.connect(link, heads[at]);
            heads[at] = link;
            link = rows.next(link);
        }
        this.heads = move(heads);
    }

    // The owner has checked absence and reserved both tables.
    set(this: mut<KeyIndex<K>>, key: K, h: uint32, slot: uint32): Placement {
        const at = h & (this.heads.len() - 1);
        const chain = this.heads[at];
        this.heads[at] = slot;
        this.size += 1;
        return { hash: h, chain };
    }

    remove<V>(this: mut<KeyIndex<K>>, key: K, h: uint32, rows: mut<Rows<K, V>>): uint32 | null {
        if (this.size === 0) {
            return null;
        }
        const at = h & (this.heads.len() - 1);
        let previous: uint32 = 0;
        let link = this.heads[at];
        while (link !== 0) {
            const next = rows.chain(link);
            if (rows.hash(link) === h && rows.row(link).key === key) {
                if (previous === 0) {
                    this.heads[at] = next;
                } else {
                    rows.connect(previous, next);
                }
                this.size -= 1;
                return link;
            }
            previous = link;
            link = next;
        }
        return null;
    }

    clear(this: mut<KeyIndex<K>>): void {
        this.heads.clear();
        this.size = 0;
    }
}
