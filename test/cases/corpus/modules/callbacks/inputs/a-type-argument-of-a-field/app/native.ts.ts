import { attr, native } from "lang:attributes";
export class Hold<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: true }) });
export declare function take<T>(x: owned<Hold<T>>): void;