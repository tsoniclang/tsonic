import { attr, native } from "lang:attributes";
attr(native({ fails: true, failslater: true, failsclose: true, reenters: false, thread: "program", executor: "caller", requires: "nothing" }));
export declare function start(delay: uint32, referenced: boolean): Task<void>;
