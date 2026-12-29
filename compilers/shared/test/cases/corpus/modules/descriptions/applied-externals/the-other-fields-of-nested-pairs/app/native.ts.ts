import { attr, native } from "lang:attributes";
export class Pair<T, U> { first: origins<T, first>; second: origins<U, second>; constructor(first: owned<T>, second: owned<U>) { this.first = move(first); this.second = move(second); } }
attr(native({ fails: false, thread: "any", requires: "nothing" }), { x: native({ keeps: false, escapes: "result" }) });
export declare function pair<T>(x: owned<T>): Pair<Pair<T, T>, Pair<T, T>>;