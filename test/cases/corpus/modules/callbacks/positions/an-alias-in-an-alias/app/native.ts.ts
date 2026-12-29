import { attr, native } from "lang:attributes";
type Pair<T> = List<T> | null;
type List<T> = ((a: T, next: owned<() => void>) => void)[];
attr(native({ fails: false, thread: "any", requires: "nothing", result: [null, { calls: ["during", "later", "repeated", "overlapping"], accepts: "native" }] }));
export declare function get(): Pair<int32>;