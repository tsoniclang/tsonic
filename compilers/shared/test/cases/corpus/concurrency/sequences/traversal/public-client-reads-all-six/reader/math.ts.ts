import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: false, thread: "any", requires: "nothing" }), { x: native({ escapes: "no" }) });
export declare function double(x:int32):int32;