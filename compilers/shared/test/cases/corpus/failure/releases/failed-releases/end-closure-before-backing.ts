import { record, notes } from "./boundary";
class Item {
    id: int32;
    constructor(id: int32) { this.id = id; }
    read(): int32 { return this.id; }
    @drop end(this: mut<Item>): void { record(this.id); }
}

function make(x: Item, y: owned<Item>): origins<() => int32, x> {
    return move((): int32 => x.id + y.read());
}
export function run(): int32[] {
    { const a = new Item(1); const f = make(a, new Item(2)); record(f()); }
    return notes();
}
