import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: false, escapes: "result" }) });
export declare function same<T>(x: owned<T>): T;