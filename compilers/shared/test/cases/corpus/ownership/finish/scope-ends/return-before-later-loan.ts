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

function work(stop: boolean): void {
    const x = new Item(5);
    if (stop) return;
    const y = new Watch(x);
    record(1);
}
export function run(stop: boolean): int32[] {
    work(stop);
    return notes();
}
