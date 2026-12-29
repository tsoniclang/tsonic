import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { x: native({ escapes: "no" }) });
export declare function read(x: boolean): boolean;
export function twice(x: boolean): boolean { return read(read(x)); }