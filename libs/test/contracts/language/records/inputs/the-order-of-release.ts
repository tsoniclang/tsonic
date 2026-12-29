import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Item { log: Arc<Atomic<int32>>; k: int32; constructor(log: owned<Arc<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
function use({ a, b }: owned<{ a: Item, b: Item, c: Item }>, last: owned<Item>): void { const inner = new Item(a.log.clone(), 5); }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); use({ a: new Item(log.clone(), 1), b: new Item(log.clone(), 2), c: new Item(log.clone(), 3) }, new Item(log.clone(), 4)); return log.value.load(); }