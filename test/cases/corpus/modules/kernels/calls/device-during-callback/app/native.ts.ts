import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "program", requires: "nothing" }), { f: native({ escapes: "no", accepts: "kernel", calls: ["during", "repeated"] }) });
export declare function each(f: (i: uint32) => void): void; attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing", device: true }), { f: native({ escapes: "no", accepts: "native", keeps: true, calls: ["during"] }) });
export declare function repeat(f: owned<() => void>): void;