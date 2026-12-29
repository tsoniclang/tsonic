import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no", requires: "minimum" }) });
export declare function abs(x:int32):int32;

        function unsafe(cb:()=>int32):int32 { return cb(); }
        function f(x:int32):int32 { return unsafe(() => abs(x)); }export function main(): void {}