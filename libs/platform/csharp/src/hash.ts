import { CryptographicOperations } from "System.Security.Cryptography";

export function equal(a: Slice<uint8>, b: Slice<uint8>): boolean {
    return CryptographicOperations.FixedTimeEquals(a, b);
}

import { Hash } from "./native/Hash.cs";
import { attr, native } from "lang:attributes";

// The CLR uses the same randomized ordinal hash for every backing store.
attr(native({ binds: Hash.textHash, thread: "any", requires: "nothing", fails: false, reenters: false }), {
    text: native({ escapes: "no" }),
});
export declare function textHash(text: string): uint32;
