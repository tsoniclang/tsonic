import { attr, native } from "lang:attributes";
export interface Runs { run(): int32; }
attr(native({ fails: false, thread: "any", requires: "nothing" }), { n: native({ escapes: "no" }), x: native({ escapes: "no", calls: ["during", "repeated"], accepts: "native" }) });
export declare function first(n: int32, x: Runs): int32;