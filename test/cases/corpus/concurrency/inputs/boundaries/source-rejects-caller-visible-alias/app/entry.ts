import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "result", writes: ["replace", "replace"] }) });
export declare function place(x:mut<int32>):mut<int32>;
function f(x:mut<int32>):mut<int32> { let n=1; return place(n); }export function main(): void {}