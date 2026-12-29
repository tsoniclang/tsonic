import { attr, native } from "lang:attributes";
import { average as imported } from "./count.mojo";

attr(
    native({
        binds: imported,
        thread: "program",
        requires: "nothing",
    }),
    { left: native({ escapes: "no" }), right: native({ escapes: "no" }) },
);
export declare function midpoint(left: float64, right: float64): float64;
