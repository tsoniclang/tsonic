import { record as note, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { note(this.n); } }
export function run(): int32[] {
    {
        const row = { a: new Item(1), b: new Item(2), c: new Item(3), d: new Item(4) };
        const { b: middle } = move(row);
        note(middle.n + 10);
    }
    return notes();
}