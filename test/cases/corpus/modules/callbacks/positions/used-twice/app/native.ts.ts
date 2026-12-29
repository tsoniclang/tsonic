import { attr, native } from "lang:attributes";
type H = (next: owned<() => void>) => void;
attr(native({ fails: false, thread: "any", requires: "nothing", result: [{ calls: ["during", "later", "repeated", "overlapping"], accepts: "native" }, { calls: ["during", "later", "repeated", "overlapping"], accepts: "native" }] }));
export declare function get(): H | H;