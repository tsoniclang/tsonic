import { attr, native as n } from "lang:attributes";
attr(n({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: n({ escapes: "no" }) });
export declare function native(x:int32):int32;
function invoke():int32 { return native(1); }
                function f():int32 { return comptime(native(1)); }export function main(): void {}