import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function consume(item: owned<Item>): boolean { record(1); return true; }
export function run(first: boolean): int32[] {
    let item = new Item(3);
    first ? consume(move(item)) : false;
    record(2);
    item = new Item(5);
    consume(move(item));
    return notes();
}
