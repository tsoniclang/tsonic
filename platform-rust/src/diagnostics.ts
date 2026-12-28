import { attr, native } from "lang:attributes";
attr(native({ runtime: "diagnostics.stack", fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function stack(): string;
