import { attr, native } from "lang:attributes";
attr(native({ runtime: "timer.start", fails: true, failslater: true, failsclose: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function start(delay: uint32, referenced: boolean): Task<void>;
