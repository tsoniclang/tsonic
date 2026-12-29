import { attr, native } from "lang:attributes";
type List<T> = T[];
type H = (next: owned<() => void>) => void;
attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function get(): List<H>;