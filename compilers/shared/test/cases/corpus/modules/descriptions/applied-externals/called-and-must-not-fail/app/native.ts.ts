import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: true, calls: ["during"] }) });
export declare function take<T>(x: owned<T>): void;