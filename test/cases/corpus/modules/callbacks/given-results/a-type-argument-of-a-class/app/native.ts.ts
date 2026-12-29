import { attr, native } from "lang:attributes";
export class Hold<T> { value: T; constructor(value: owned<T>) { this.value = move(value); } }
attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function get(): Hold<(next: owned<() => void>) => void>;