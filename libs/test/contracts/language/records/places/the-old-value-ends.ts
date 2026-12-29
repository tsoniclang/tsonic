import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Item { log: Arc<Atomic<int32>>; k: int32; constructor(log: owned<Arc<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
function fill(log: Arc<Atomic<int32>>): void { let a = new Item(log.clone(), 1); let b = new Item(log.clone(), 2); ({ a, b } = { a: new Item(log.clone(), 3), b: new Item(log.clone(), 4) }); }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); fill(log); return log.value.load(); }