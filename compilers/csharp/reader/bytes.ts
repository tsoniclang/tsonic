// Transfer the input bytes to the shared compiler host.
import type { InputBytes } from "@platform/input";
import { attr, native } from "lang:attributes";

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }), {
    content: native({ keeps: true }),
});
export declare function input(content: owned<uint8[]>): InputBytes;
