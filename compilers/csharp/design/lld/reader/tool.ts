import { attr, native } from "lang:attributes";

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function runtime(): string;

attr(native({ fails: true, reenters: false, thread: "program", requires: "nothing" }));
export declare function program(): string;
