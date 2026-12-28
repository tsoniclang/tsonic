import { process_seed as nativeProcessSeed } from "./hash.mojo";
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
