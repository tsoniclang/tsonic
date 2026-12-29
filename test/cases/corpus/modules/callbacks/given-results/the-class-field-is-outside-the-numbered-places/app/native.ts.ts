import { attr, native } from "lang:attributes";
export class Box { call: (n: int32) => void; constructor(call: owned<(n: int32) => void>) { this.call = move(call); } }
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: false, escapes: "result", calls: ["during", "repeated"], accepts: "native" }) });
export declare function pass(x: owned<Box>): Box;
attr(native({ fails: false, thread: "any", requires: "nothing" }), { n: native({ escapes: "no" }) });
export declare function record(n: int32): void;
attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function drain(): int32;