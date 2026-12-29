import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no", requires: "minimum" }) });
export declare function abs(x:int32):int32;
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no" }) });
export declare function abs(x:boolean):boolean;

        function f(x:int32):int32|null {
            if (x===-2147483648) return null;
            return unsafe(() => abs(x));
        }
        function g(flag:boolean):boolean { return abs(flag); }export function main(): void {}