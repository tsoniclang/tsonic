import { attr, native } from "lang:attributes";
export class Key { n: int32; constructor() { this.n = 2; } }
attr(native({ category: "owner", release: "platform" }));
export declare class Permit { private readonly key: borrow<Key>; }
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { k: native({ escapes: "result" }) });
export declare function enter(k: Key): origins<Permit, k>;
export class Data {
    n: int32;
    constructor(n: int32) { this.n = n; }
}
