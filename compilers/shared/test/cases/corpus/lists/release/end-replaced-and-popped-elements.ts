import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

export function run(): int32[] {
    {
        let list: Item[] = [new Item(1), new Item(2)];
        list[0] = new Item(3);
        const last = list.pop();
        list.clear();
        record(4);
    }
    return notes();
}
