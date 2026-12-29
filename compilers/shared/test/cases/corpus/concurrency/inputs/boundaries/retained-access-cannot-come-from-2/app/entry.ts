import { attr, native } from "lang:attributes";
attr(native({ fails: true, reenters: true, thread: "any", requires: "nothing" }), { x: native({ escapes: "no", writes: ["replace", "none"], keeps: true }) });
export declare function store(x:mut<int32>):void;
export function main(): void {}