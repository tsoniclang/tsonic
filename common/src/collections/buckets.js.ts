import { Key } from "./hash";
import { KeyIndex as EngineIndex } from "platform:buckets";

export { hash } from "./hash";
export type { Key, Integers } from "./hash";

// The engine sees only stable slot numbers, never a reference to V.
export class KeyIndex<K extends Key> {
    private index: EngineIndex<K>;

    constructor() { this.index = new EngineIndex<K>(); }

    len(): uint32 { return this.index.len(); }
    find(key: K): uint32 | null { return this.index.find(key); }
    set(this: mut<KeyIndex<K>>, key: K, slot: uint32): void { this.index.set(key, slot); }
    remove(this: mut<KeyIndex<K>>, key: K): void { this.index.remove(key); }
    clear(this: mut<KeyIndex<K>>): void { this.index.clear(); }
}
