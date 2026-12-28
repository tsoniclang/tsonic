import { Key, hash, keyed, Integers } from "./hash";
import { seed } from "./seed";

export { hash } from "./hash";
export type { Key, Integers } from "./hash";

function mixed(key: string, salt: uint64): uint32 { return keyed(key, salt); }
function mixed(key: boolean, salt: uint64): uint32 { return hash(key); }
function mixed<I extends Integers>(key: I, salt: uint64): uint32 { return hash(key); }

type Link<K> = { key: K, hash: uint32, slot: uint32 };

export class KeyIndex<K extends Key> {
    private readonly salt: uint64;
    private rows: Link<K>[][];
    private size: uint32;

    constructor() {
        this.salt = seed();
        this.rows = [];
        this.size = 0;
    }

    len(): uint32 { return this.size; }

    find(key: K): uint32 | null {
        if (this.size === 0) return null;
        const h = mixed(key, this.salt);
        for (const link of this.rows[h % this.rows.len()]) {
            if (link.hash === h && link.key === key) return link.slot;
        }
        return null;
    }

    private grow(this: mut<KeyIndex<K>>): void {
        const count = this.rows.len();
        if (count === 4294967295) throw new Error("The result does not fit the type");
        const next: uint32 = count === 0 ? 8 : count > 2147483647 ? 4294967295 : count * 2;
        let rows: Link<K>[][] = [];
        rows.reserve(next);
        while (rows.len() < next) rows.push([]);
        for (const row of this.rows) {
            for (const link of row) {
                rows[link.hash % next].push({ key: link.key, hash: link.hash, slot: link.slot });
            }
        }
        this.rows = move(rows);
    }

    set(this: mut<KeyIndex<K>>, key: K, slot: uint32): void {
        const h = mixed(key, this.salt);
        if (this.rows.len() !== 0) {
            const bucket = h % this.rows.len();
            for (let i: uint32 = 0; i < this.rows[bucket].len(); i++) {
                if (this.rows[bucket][i].key === key) {
                    this.rows[bucket][i].slot = slot;
                    return;
                }
            }
        }
        if (this.size === this.rows.len()) this.grow();
        const dest = h % this.rows.len();
        this.rows[dest].push({ key, hash: h, slot });
        this.size++;
    }

    remove(this: mut<KeyIndex<K>>, key: K): void {
        if (this.size === 0) return;
        const bucket = mixed(key, this.salt) % this.rows.len();
        for (let i: uint32 = 0; i < this.rows[bucket].len(); i++) {
            if (this.rows[bucket][i].key === key) {
                this.rows[bucket].remove(i);
                this.size--;
                return;
            }
        }
    }

    clear(this: mut<KeyIndex<K>>): void {
        this.rows.clear();
        this.size = 0;
    }
}
