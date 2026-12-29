import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no", requires: "minimum" }) });
export declare function abs(x:int32):int32;
function f(x:int32):int32 { const cb=():int32=>abs(x); return unsafe(() => abs(cb())); }export function main(): void {}