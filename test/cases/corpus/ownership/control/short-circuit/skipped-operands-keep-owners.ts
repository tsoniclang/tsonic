import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function consume(item: owned<Item>): boolean { return true; }
export function run(): int32[] {
    const a = new Item(1);
    const b = new Item(2);
    const c = new Item(3);
    false && consume(move(a));
    true || consume(move(b));
    false ? consume(move(c)) : false;
    consume(move(c));
    consume(move(b));
    consume(move(a));
    return notes();
}
