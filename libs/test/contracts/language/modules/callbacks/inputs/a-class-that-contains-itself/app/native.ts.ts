import { Arc } from "common:arc";
import { attr, native } from "lang:attributes";
export class Link<T> { next: Arc<Link<T>> | null; value: T; constructor(value: owned<T>) { this.next = null; this.value = move(value); } }
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: true }) });
export declare function take<T>(x: owned<Link<T>>): void;