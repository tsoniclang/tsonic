import {
    process_seed as nativeProcessSeed,
    unit_word as nativeUnitWord
} from "./native/hash.rs";
import { black_box } from "std::hint";

export function keep(value: uint32): uint32 {
    return black_box<uint32>(value);
}

import { attr, native } from "lang:attributes";

// One random key per process, fixed before publication to any thread.
attr(native({ binds: nativeProcessSeed, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function processSeed(): uint64;

// Read up to four UTF-8 bytes at the native offset. First unit low.
// Zero-fill missing high units, including a read beyond the end.
attr(native({ binds: nativeUnitWord, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function unitWord(text: string, offset: uint32): uint32;
