import { record as note, notes } from "./boundary";
class Item { n: int32; constructor(n: int32) { this.n = n; } @drop end(this: mut<Item>): void { note(this.n); } }
function clear(items: mut<Item[]>): int32[] { items.clear(); return notes(); }
export function run(): int32[] { let items: Item[] = []; return clear(items); }