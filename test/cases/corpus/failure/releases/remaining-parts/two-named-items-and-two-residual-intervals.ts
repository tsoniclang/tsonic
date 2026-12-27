import { record as note, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { note(this.n); } }
export function run(): int32[] {
    {
        const xs: Item[] = [new Item(1), new Item(2), new Item(3), new Item(4), new Item(5)];
        const [a, , c] = move(xs);
        note(a.n * 10 + c.n);
    }
    return notes();
}