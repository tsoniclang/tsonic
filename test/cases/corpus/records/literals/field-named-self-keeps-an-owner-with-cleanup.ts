import { record, notes } from "./boundary";
class Item {
    a: int64; b: int64; c: int64;
    constructor() { this.a = 1; this.b = 2; this.c = 3; }
    @drop end(this: mut<Item>): void { record(int32(this.c)); }
}
type Row = { self: Item, self_1: string };
function take(row: owned<Row>): void { record(int32(row.self.a)); }
export function run(): int32[] {
    take({ self: new Item(), self_1: "other" });
    return notes();
}