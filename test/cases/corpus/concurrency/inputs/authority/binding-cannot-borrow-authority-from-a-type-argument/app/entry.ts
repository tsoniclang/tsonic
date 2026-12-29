import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no", requires: "minimum" }) });
export declare function abs(x:int32):int32;
function f<N extends comptime<int32>>(v:int32):int32 { return unsafe(() => abs(N)); }
export function main(): void { f<-2147483648>(1); }