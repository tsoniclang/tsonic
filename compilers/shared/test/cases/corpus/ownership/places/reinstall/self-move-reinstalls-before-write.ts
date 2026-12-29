import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

export function run(): int32[] {
    {
        let x = new Item(1);
        x = move(x);
        record(3);
        x = new Item(2);
        record(4);
    }
    return notes();
}
