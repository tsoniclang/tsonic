import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ escapes: "result" }) });
export declare function hold<T>(x: mut<int32>): T;