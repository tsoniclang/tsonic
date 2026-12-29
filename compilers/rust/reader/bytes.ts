import { attr, native } from "lang:attributes";

// An input of the compiler from the bytes of a file. `platform/backend/bytes.ts` has the code for Rust.
import type { InputBytes } from "@platform/input";

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    content: native({ keeps: true }),
});
export declare function input(content: owned<uint8[]>): InputBytes;
