import { Map } from "common:collections";
class Item { n: int32; constructor() { this.n = 0; } }
function raise(n: mut<int32>): void { n += 5; }
export function run(): int32 { let items = new Map<string, Item>(); items.set("a", new Item()); items["a"].n = 2; raise(items["a"].n); return items["a"].n; }