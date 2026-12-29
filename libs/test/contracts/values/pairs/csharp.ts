import { attr, native } from "lang:attributes";
import { Counts } from "./Counts.cs";

attr(
    native({
        binds: Counts.Average,
        thread: "program",
        requires: "nothing",
    }),
    { left: native({ escapes: "no" }), right: native({ escapes: "no" }) },
);
export declare function midpoint(left: float64, right: float64): float64;
