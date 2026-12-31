import { attr, native } from "lang:attributes";
attr(native({ category: "owner", release: "platform" }), {
    constructor: native({thread: "any", requires: "nothing", fails: false, reenters: false})
});
export declare class Key { constructor(); }
attr(native({ category: "owner", release: "platform" }));
export declare class Permit { private readonly key: borrow<Key>; }
attr(native({ fails: false, reenters: false, thread: "any", requires: "nothing" }), { k: native({ escapes: "result" }) });
export declare function enter(k: Key): origins<Permit, k>;
export class Item { run: origins<() => int32, run>; constructor(run: owned<() => int32>) { this.run = move(run); } }
export class Rows {
    items: Item[];
    constructor(x: owned<Item>) { this.items = [move(x)]; }
    take(this: mut<Rows>): origins<Item, this> { return this.items.remove(0); }
}
export class Data {
    rows: Rows;
    constructor(x: owned<Item>) { this.rows = new Rows(move(x)); }
    empty(): boolean { return this.rows.items.len() === 0; }
}
