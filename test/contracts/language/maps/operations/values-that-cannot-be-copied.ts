import { Map } from "common:collections";
class Item { n: int32; constructor(n: int32) { this.n = n; } }
export function run(): int32 {
    let items = new Map<string, Item>();
    items.set("a", new Item(1));
    items.set("b", new Item(2));
    const old = items.replace("a", new Item(3));
    const taken = items.remove("b");
    if (old === null || taken === null || !items.containsKey("a")) return 0;
    return old.n * 100 + taken.n * 10 + items["a"].n;
}