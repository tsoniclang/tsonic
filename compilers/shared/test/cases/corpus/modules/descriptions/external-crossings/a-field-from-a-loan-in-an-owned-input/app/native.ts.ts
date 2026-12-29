import { attr, native } from "lang:attributes";
export class See { v: borrow<int32, v>; constructor(v: int32) { this.v = v; } }
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: false, escapes: "result" }) });
export declare function seen<T>(x: owned<T>): origins<See, { v: x }>;