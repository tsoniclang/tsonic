import { attr, native } from "lang:attributes";
attr(native({ fails: true, thread: "any", requires: "nothing", reenters: true }), { f: native({ keeps: true, calls: ["during"], accepts: "native" }) });
export declare function invoke<T>(f: owned<T>): int32;