import { Rc, Weak } from "common:rc";
import { drop } from "lang:classes";
import { Atomic } from "common:atomic";
class Item {
    readonly ends: Rc<Atomic<uint32>>;
    constructor(ends: owned<Rc<Atomic<uint32>>>) {
        this.ends = move(ends);
    }
    @drop retire(this: mut<Item>): void {
        this.ends.value.fetchAdd(1);
    }
}

function observe(ends: Rc<Atomic<uint32>>): Weak<Item> {
    const a = new Rc<Item>(new Item(ends.clone()));
    const b = a.clone();
    const w = b.downgrade();
    const v = w.upgrade();
    if (v === null || !a.ptrEq(v) || !a.ptrEq(b)) {
        throw new Error("Lost owner");
    }
    return w.clone();
}

export function main(): void {
    const ends = new Rc<Atomic<uint32>>(new Atomic<uint32>(0));
    const weak = observe(ends);
    if (weak.upgrade() !== null || ends.value.load() !== 1) {
        throw new Error("Retired owner");
    }
}
