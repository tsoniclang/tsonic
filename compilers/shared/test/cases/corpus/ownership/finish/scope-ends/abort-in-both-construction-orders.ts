import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

class Pair {
    x: Item;
    y: Item;
    z: Item;
    constructor(first: boolean, fail: boolean) {
        if (first) { this.x = new Item(1); this.y = new Item(2); }
        else { this.y = new Item(2); this.x = new Item(1); }
        if (fail) throw new Error("partial");
        this.z = new Item(3);
    }
}
export function run(first: boolean, fail: boolean): int32[] {
    try { const p = new Pair(first, fail); } catch { record(4); }
    return notes();
}
