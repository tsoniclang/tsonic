import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no", requires: "minimum" }) });
export declare function abs(x:int32):int32;
function f(cb:()=>int32):int32 { return unsafe(cb); }export function main(): void {}