import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { f: native({ escapes: "no", keeps: true, calls: ["later", "repeated"], accepts: "native" }) });
export declare function keep(f:owned<()=>int32>):void;
function f(x:int32):void { keep(() => x); }export function main(): void {}