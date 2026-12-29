import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Item { log: Arc<Atomic<int32>>; k: int32; constructor(log: owned<Arc<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
function three(log: Arc<Atomic<int32>>): Item[] { let all: Item[] = [new Item(log.clone(), 1), new Item(log.clone(), 2)]; all.push(new Item(log.clone(), 3)); return move(all); }
export function end(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); { const all = three(log); } return log.value.load(); }
export function clear(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); let all = three(log); all.clear(); const n = log.value.load(); return n * 10 + int32(all.len()); }
export function assign(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); let all = three(log); all[1] = new Item(log.clone(), 4); all.clear(); return log.value.load(); }
export function take(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); let all = three(log); const first = all.remove(0); all.clear(); return log.value.load() * 10 + first.k; }
export function replace(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); let all = three(log); all = []; return log.value.load(); }