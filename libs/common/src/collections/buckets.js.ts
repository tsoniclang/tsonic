import { Key } from "./hash";
import { Rows, Placement } from "./rows";
import { KeyIndex as EngineIndex } from "platform:buckets";

export { hash } from "./hash";
export type { Key, Integers } from "./hash";

// The engine sees the key and stable slot number. It never sees V.
export class KeyIndex<K extends Key> {
    private index: EngineIndex<K>;

    constructor() {
        this.index = new EngineIndex<K>();
    }

    len(): uint32 {
        return this.index.len();
    }
    hashOf(key: K): uint32 {
        return 0;
    }

    find<V>(key: K, h: uint32, rows: Rows<K, V>): uint32 | null {
        return this.index.find(key);
    }
    reserve<V>(this: mut<KeyIndex<K>>, needed: uint32, rows: mut<Rows<K, V>>): void {}

    set(this: mut<KeyIndex<K>>, key: K, h: uint32, slot: uint32): Placement {
        this.index.set(key, slot);
        return { hash: h, chain: 0 };
    }

    remove<V>(this: mut<KeyIndex<K>>, key: K, h: uint32, rows: mut<Rows<K, V>>): uint32 | null {
        const slot = this.index.find(key);
        if (slot !== null) {
            this.index.remove(key);
        }
        return slot;
    }

    clear(this: mut<KeyIndex<K>>): void {
        this.index.clear();
    }
}
