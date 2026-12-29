import { record as note, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { note(this.n); } }
function clear<T>(items: mut<T[]>): void { items.clear(); }
export function run(): int32[] {
    let items: Item[][] = [[new Item(3)], [new Item(4)]];
    clear(items);
    return notes();
}