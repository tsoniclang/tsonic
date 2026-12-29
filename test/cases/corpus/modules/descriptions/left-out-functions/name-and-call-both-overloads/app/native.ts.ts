import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ escapes: "no" }) });
export declare function abs(x: boolean): boolean;
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ escapes: "no", requires: "minimum" }) });
export declare function abs(x: int32): int32;