// Generated shapes 8
import { record, notes, started } from "./boundary";

function* pending(n: owned<int32>): Sequence<int32> {
    try { yield n; }
    finally { record(n); throw new Error("close"); }
}

class Item {
    n: int32;
    constructor(n: int32) { this.n = n; }
    @drop end(this: mut<Item>): void { record(this.n); }
}

class Pair {
    a: Item;
    b: Item;
    constructor(a: owned<Item>, b: owned<Item>, xs: mut<Sequence<int32>[]>) {
        this.a = move(a);
        xs.clear();
        this.b = move(b);
    }
}
export function run(): int32[] {
    let xs: Sequence<int32>[] = [started(pending(2))];
    try { const pair = new Pair(new Item(6), new Item(7), xs); }
    catch { record(8); }
    return notes();
}
