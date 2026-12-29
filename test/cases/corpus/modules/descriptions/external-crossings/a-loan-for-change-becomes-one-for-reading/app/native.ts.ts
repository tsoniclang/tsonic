import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: false, escapes: "result" }) });
export declare function turn<T, U>(x: owned<T>): U;