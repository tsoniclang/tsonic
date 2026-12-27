import { record as note, notes } from "./boundary";
class Item {
    left: int32;
    right: int32;
    constructor(a: boolean, b: boolean) {
        if (a) this.left = 2;
        if (b) this.right = 3;
        throw new Error("stop");
    }
    @drop end(this: mut<Item>): void { note(this.left * 10 + this.right); }
}
export function run(a: boolean, b: boolean): int32[] {
    try { const item = new Item(a, b); }
    catch { note(9); }
    return notes();
}