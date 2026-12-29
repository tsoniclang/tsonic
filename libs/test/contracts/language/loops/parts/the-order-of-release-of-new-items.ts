import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Item { log: Arc<Atomic<int32>>; k: int32; constructor(log: owned<Arc<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
function* make(log: owned<Arc<Atomic<int32>>>): Sequence<{ x: Item, y: Item }> { yield { x: new Item(log.clone(), 1), y: new Item(log.clone(), 2) }; yield { x: new Item(log.clone(), 3), y: new Item(log.clone(), 4) }; }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); for (const { x } of make(log.clone())) { x.log.value.store(x.log.value.load() * 10 + 9); } return log.value.load(); }