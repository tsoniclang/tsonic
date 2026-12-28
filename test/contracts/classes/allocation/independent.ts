import { Block, allocate, put, take, read } from "lang:storage";
import { unsafe } from "lang:unsafe";

class Box<T> {
    private slot: Block<T>;
    constructor(x: owned<T>) {
        this.slot = allocate<T>(1);
        unsafe(() => put(this.slot, 0, move(x)));
    }
    peek(): borrow<T, this> { return unsafe(() => read(this.slot, 0)); }
    release(this: owned<Box<T>>): T { return unsafe(() => take(this.slot, 0)); }
}
export function main(): void {
    const box = new Box<uint32>(9);
    const old: uint32 = box.peek();
    if (move(box).release() !== old) throw new Error("Transfer");
}
