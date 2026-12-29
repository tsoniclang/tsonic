import { attr, native } from "lang:attributes";
export class Point { n: int32; constructor() { this.n = 0; } }
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: true, calls: ["during", "later", "repeated", "overlapping"], accepts: "native" }) });
export declare function take(x: owned<Point>): void;