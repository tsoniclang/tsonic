import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no" }) });
export declare function clock(x:int32):int32;
function invoke():int32 { return clock(1); }
                function f():int32 { return comptime(clock(1)); }export function main(): void {}