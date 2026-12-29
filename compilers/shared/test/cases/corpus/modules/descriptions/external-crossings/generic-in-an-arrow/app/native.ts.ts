import { attr, native } from "lang:attributes";
attr(native({ fails: false, thread: "any", requires: "nothing", types: [{ takes: "plain" }] }));
export declare function size<T>(): int32;