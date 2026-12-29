import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: false, calls: ["later"], accepts: "native" }) });
export declare function take<T>(x: owned<T>): void;