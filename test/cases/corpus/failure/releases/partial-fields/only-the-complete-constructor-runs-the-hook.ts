import { record as note, notes } from "./boundary";
class Item {
    n: int32;
    constructor(ready: boolean) {
        if (ready) this.n = 7;
        throw new Error("stop");
    }
    @drop end(this: mut<Item>): void { note(this.n); }
}
export function run(ready: boolean): int32[] {
    try { const item = new Item(ready); }
    catch { note(9); }
    return notes();
}