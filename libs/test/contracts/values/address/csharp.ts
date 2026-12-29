import { attr, native } from "lang:attributes";
import { type Pointer } from "@tsonic/pointers";
import { Address } from "./Address.cs";

attr(
    native({
        binds: Address.Expose,
        thread: "program",
        requires: { text: "Keep the allocation live and stationary until the last use of its address." },
    }),
    { p: native({ escapes: "no" }) },
);
export declare function addressOf(p: Pointer<uint8>): uint64;
