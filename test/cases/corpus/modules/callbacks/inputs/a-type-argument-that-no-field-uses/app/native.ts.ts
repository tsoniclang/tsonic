import { attr, native } from "lang:attributes";
export class Tag<T> { n: int32; constructor() { this.n = 0; } }
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: true }) });
export declare function take(x: owned<Tag<() => void>>): void;