import { attr, native } from "lang:attributes";
export interface Runs { run(): void; }
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: true, calls: ["during", "later", "repeated", "overlapping"], accepts: "native" }) });
export declare function take(x: owned<Runs>): void;