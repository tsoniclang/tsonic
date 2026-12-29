import { attr, native } from "lang:attributes";
export class Box { call: (next: owned<() => void>) => void; constructor(call: owned<(next: owned<() => void>) => void>) { this.call = move(call); } }
attr(native({ fails: false, thread: "any", requires: "nothing" }));
export declare function get(): Box;