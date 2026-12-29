import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}
class Watch {
    value: borrow<Item, value>;
    constructor(value: Item) { this.value = value; }
    @drop end(this: mut<Watch>): void { record(this.value.id + 1); }
}

export function run(): int32[] {
    {
        const x = new Item(7);
        const y = new Watch(x);
    }
    return notes();
}
