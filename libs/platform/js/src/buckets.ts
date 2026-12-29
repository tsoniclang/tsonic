import { attr, native } from "lang:attributes";
import { KeyIndex as EngineIndex } from "./native/buckets.js";

// Empty on construction. The JS provider uses Map<K, number>. A missing
// lookup returns null. No iterator, payload release or table order here.
attr(
    native({
        binds: EngineIndex,
        category: "owner",
        release: "platform",
        types: [{ takes: "any", storage: "stored" }],
    }),
    {
        constructor: native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
        len: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: false, reenters: false }),
        find: native({
            receiver: { escapes: "no" },
            thread: "any",
            requires: "nothing",
            fails: false,
            reenters: false,
        }),
        set: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: true, reenters: false }),
        remove: native({
            receiver: { escapes: "no" },
            thread: "any",
            requires: "nothing",
            fails: false,
            reenters: false,
        }),
        clear: native({
            receiver: { escapes: "no" },
            thread: "any",
            requires: "nothing",
            fails: false,
            reenters: false,
        }),
    },
);
export declare class KeyIndex<
    K extends string | boolean | int8 | uint8 | int16 | uint16 | int32 | uint32 | int64 | uint64 | int128 | uint128,
> {
    constructor();
    len(): uint32;
    find(key: K): uint32 | null;
    set(this: mut<KeyIndex<K>>, key: K, slot: uint32): void;
    remove(this: mut<KeyIndex<K>>, key: K): void;
    clear(this: mut<KeyIndex<K>>): void;
}
