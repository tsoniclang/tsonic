import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Item { log: Arc<Atomic<int32>>; readonly k: int32; constructor(log: owned<Arc<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
function first<N extends comptime<uint32>>(xs: owned<Item[N]>): int32 { const [a, , b] = move(xs); return a.k * 10 + b.k; }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); const n = first<3>([new Item(log.clone(), 1), new Item(log.clone(), 2), new Item(log.clone(), 3)]); const m = first<4>([new Item(log.clone(), 4), new Item(log.clone(), 5), new Item(log.clone(), 6), new Item(log.clone(), 7)]); return log.value.load(); }