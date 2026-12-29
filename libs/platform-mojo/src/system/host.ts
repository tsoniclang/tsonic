import { attr, native } from "lang:attributes";
attr(native({ runtime: "target.linux", fails: false, reenters: false, thread: "any", requires: "nothing" }));
export declare function linux(): boolean;
