import { record as note, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { note(this.n); } }
function clear(items: mut<Item[]>): void { items.clear(); }
export function run(): int32[] {
    let items: Item[] = [new Item(1), new Item(2)];
    clear(items); clear(items);
    return notes();
}