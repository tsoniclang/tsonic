import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function consume(x: owned<Item>, n: int32): void { record(n); }
export function run(first: boolean): int32[] {
    {
        let x = new Item(3);
        first ? consume(move(x), 1) : consume(move(x), 2);
        x = new Item(4);
    }
    return notes();
}
