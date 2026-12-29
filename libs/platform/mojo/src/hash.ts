import { process_seed as nativeProcessSeed, unit_word } from "./native/hash.mojo";
import { keep as observe } from "std.benchmark.compiler";

// LLD §10. The reference stays inside the pinned scalar call.
export function keep(value: uint32): uint32 {
    observe(value);
    return value;
}

import { attr, native } from "lang:attributes";

// One random key per process, fixed before publication to any thread.
attr(native({ binds: nativeProcessSeed, thread: "any", requires: "nothing", fails: true, reenters: false }));
export declare function processSeed(): uint64;

// Read at most four UTF-8 bytes, first byte low, padding with zero.
attr(native({ binds: unit_word, thread: "any", requires: "nothing", fails: false, reenters: false }));
export declare function unitWord(text: string, offset: uint32): uint32;
