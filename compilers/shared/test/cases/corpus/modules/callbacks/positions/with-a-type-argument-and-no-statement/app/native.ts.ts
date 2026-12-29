import { attr, native } from "lang:attributes";
type H<T> = (next: T) => void;
attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function get(): (n: int32) => H<() => void>;