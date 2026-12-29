import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ escapes: "result" }) });
export declare function look<T>(x: int32): T;