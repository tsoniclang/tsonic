import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { cb: native({ escapes: "no", keeps: true, calls: ["later", "repeated"], accepts: "native" }) });
export declare function store(cb:()=>int32):void;
export function main(): void {}