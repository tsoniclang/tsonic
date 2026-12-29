import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing", ends: true }));
export declare function make<T>(): T;