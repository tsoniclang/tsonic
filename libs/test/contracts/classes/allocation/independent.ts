import { Block, allocate, put, take, end } from "lang:storage";
import { unsafe } from "lang:unsafe";
import { drop } from "lang:classes";

class Pair<H, T> {
    private header: origins<H, h>;
    private data: origins<Block<T>, x>;
    private live: boolean;
    constructor(h: owned<H>, x: owned<T>) {
        this.header = move(h);
        this.data = allocate<T>(1);
        this.live = false;
        unsafe(() => put(this.data, 0, move(x)));
        this.live = true;
    }
    head(): borrow<H, this> {
        return this.header;
    }
    take(this: mut<Pair<H, T>>): T {
        if (!this.live) {
            throw new Error("Empty");
        }
        this.live = false;
        return unsafe(() => take(this.data, 0));
    }
    @drop close(this: mut<Pair<H, T>>): void {
        if (this.live) {
            unsafe(() => end(this.data, 0));
        }
    }
}
export function main(): void {
    let x = new Pair<uint32, uint32>(3, 4);
    if (x.take() !== 4 || x.head() !== 3) {
        throw new Error("Retirement order");
    }
}
