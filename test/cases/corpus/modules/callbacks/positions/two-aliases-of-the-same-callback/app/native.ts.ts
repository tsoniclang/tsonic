import { attr, native } from "lang:attributes";
type H = (next: owned<() => void>) => void;
attr(native({ fails: false, thread: "any", requires: "nothing", result: [{ calls: ["during", "later", "repeated", "overlapping"], accepts: "native" }, { calls: ["during", "later", "repeated", "overlapping"], accepts: "native" }] }));
export declare function get(): H | H;
attr(native({ fails: false, thread: "any", requires: "nothing" }), { n: native({ escapes: "no" }) });
export declare function record(n: int32): void;
attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function drain(): int32;