import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: false, escapes: "result" }) });
export declare function part<T>(x: owned<T>): borrow<int32, x>;