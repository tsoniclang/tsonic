import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function discard<T>(x: owned<T>): void {}
export function run(): int32[] {
    discard<Item>(new Item(7));
    record(8);
    return notes();
}
