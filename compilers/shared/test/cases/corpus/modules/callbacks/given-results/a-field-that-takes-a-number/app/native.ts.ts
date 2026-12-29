import { attr, native } from "lang:attributes";
export class Box { call: (n: int32) => void; constructor(call: owned<(n: int32) => void>) { this.call = move(call); } }
attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function get(): Box;