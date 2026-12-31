import { CryptographicOperations } from "System.Security.Cryptography";

export function equal(a: Slice<uint8>, b: Slice<uint8>): boolean {
    return CryptographicOperations.FixedTimeEquals(a, b);
}

import { Hash } from "./native/Hash.cs";
import { attr, native } from "lang:attributes";

// One random key per process, fixed before publication to any thread.
attr(native({ binds: Hash.processSeed, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function processSeed(): uint64;

// Read up to two UTF-16 units at the native offset. First unit low.
// Zero-fill missing high units, including a read beyond the end.
attr(native({ binds: Hash.unitWord, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
    offset: native({ escapes: "no" }),
});
export declare function unitWord(text: string, offset: uint32): uint32;
