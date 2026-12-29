import { attr, native } from "lang:attributes";
import { type Pointer } from "@tsonic/pointers";
import { expose as imported } from "./address.mojo";

attr(
    native({
        binds: imported,
        thread: "program",
        requires: { text: "Keep the allocation live and stationary until the last use of its address." },
    }),
    { p: native({ escapes: "no" }) },
);
export declare function addressOf(p: Pointer<uint8>): uint64;
