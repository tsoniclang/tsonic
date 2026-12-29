import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no", requires: "minimum" }) });
export declare function abs(x:int32):int32;
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no" }) });
export declare function abs(x:boolean):boolean;
function g():boolean { return unsafe(() => abs(true)); }export function main(): void {}