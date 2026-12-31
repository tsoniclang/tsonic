import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing", reenters: false }), { values: native({ escapes: "result" }) });
export declare function last<T>(values: T[]): borrow<T>;
