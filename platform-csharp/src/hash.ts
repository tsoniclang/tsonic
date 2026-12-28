import { CryptographicOperations } from "System.Security.Cryptography";

export function equal(a: Slice<uint8>, b: Slice<uint8>): boolean {
    return CryptographicOperations.FixedTimeEquals(a, b);
}

import { Hash } from "./Hash.cs";
import { attr, native } from "lang:attributes";

// One random key per process, fixed before publication to any thread.
attr(native({ binds: Hash.processSeed, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function processSeed(): uint64;
