import { attr, native } from "lang:attributes";
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }));
export declare function tick(): Task<void>;
