import { Engine as HostEngine, test as HostTest, search as HostSearch } from "./native/pattern.js";
import { attr, native } from "lang:attributes";
import { Send, Sync } from "lang:capabilities";
import { Unsafe } from "lang:unsafe";

// The owner stays within one isolate. Synchronous operations cannot overlap
// or call back. Only a fresh result escapes. Search clears its private cursor
// in finally and the checked flags give the boolean test no cursor.
attr(native({ binds: HostEngine, category: "owner", release: "platform" }), {
    constructor: native({ thread: "any", requires: "nothing", fails: true, reenters: false }),
    test: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: true, reenters: false }),
    search: native({ receiver: { escapes: "no" }, thread: "any", requires: "nothing", fails: true, reenters: false }),
});
export declare class Engine implements Unsafe<Send>, Unsafe<Sync> {
    constructor(pattern: string, flags: string);
    test(text: string): boolean;
    search(text: string, from: uint32): int64[] | null;
}

// The literal table holds 256 entries keyed by spelling and flags.
// At capacity a new key evicts the oldest insertion. Hits leave order alone.
// Test omits indices. Search returns UTF-16 pairs including group zero.
// Both ends of an absent capture are -1.
attr(native({ binds: HostTest, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function test(pattern: string, flags: string, text: string): boolean;
attr(native({ binds: HostSearch, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function search(pattern: string, flags: string, text: string, from: uint32): int64[] | null;
