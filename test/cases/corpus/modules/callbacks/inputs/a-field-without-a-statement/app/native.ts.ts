import { attr, native } from "lang:attributes";
export class Box { call: () => void; constructor(call: owned<() => void>) { this.call = move(call); } }
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: true }) });
export declare function take(x: owned<Box>): void;