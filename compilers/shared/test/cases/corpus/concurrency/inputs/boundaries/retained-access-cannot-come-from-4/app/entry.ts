import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no", calls: ["during", "repeated"], accepts: "passes" }) });
export declare function read(x:int32):int32;
export function main(): void {}