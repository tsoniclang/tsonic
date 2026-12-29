import { Map } from "common:collections";
import { record as note, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { note(this.n); } }
function clear(items: mut<Map<string, Item>>): void { items.clear(); }
export function run(): int32[] {
    let items = new Map<string, Item>();
    items.set("a", new Item(1)); items.set("a", new Item(2));
    clear(items);
    return notes();
}