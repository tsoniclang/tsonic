import { later } from "./turn";
import { record, notes } from "./boundary";
class Item {
    a: int64; b: int64; c: int64;
    constructor() { this.a = 1; this.b = 2; this.c = 3; }
    @drop end(this: mut<Item>): void { record(int32(this.c)); }
    async read(): Task<uint8[] | null> {
        let self = new Item(); self.b = this.b;
        await later();
        return [uint8(self.b)];
    }
}
export async function run(): Task<int32[]> {
    {
        const item = new Item();
        const result = await item.read();
        if (result !== null) record(int32(result[0]));
    }
    return notes();
}