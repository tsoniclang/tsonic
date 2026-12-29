import { observe as onObserve, closed as onClosed } from "./events.mjs";
import { attr, native } from "lang:attributes";

attr(native({ binds: onObserve, fails: true, reenters: false, thread: "any", requires: "nothing" }), {
    red: native({ escapes: "no" }),
    first: native({ escapes: "no" }),
    second: native({ escapes: "no" }),
    count: native({ escapes: "no" }),
});
export declare function observe(red: int32, first: float32, second: float32, count: uint32): void;

attr(native({ binds: onClosed, fails: false, reenters: false, thread: "any", requires: "nothing" }));
export declare function closed(): void;
