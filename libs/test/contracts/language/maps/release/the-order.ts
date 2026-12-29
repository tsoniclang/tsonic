import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
import { Map } from "common:collections";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class Item { log: Arc<Log>; k: int32; constructor(log: owned<Arc<Log>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.n.store(this.log.value.n.load() * 10 + this.k); } }
export function clear(): int32 { const log = new Arc<Log>(new Log()); let all = new Map<int32, Item>(); for (let i: int32 = 1; i < 4; i += 1) all.set(i, new Item(log.clone(), i)); all.clear(); return log.value.n.load(); }
export function leave(): int32 { const log = new Arc<Log>(new Log()); { let all = new Map<int32, Item>(); for (let i: int32 = 1; i < 4; i += 1) all.set(i, new Item(log.clone(), i)); all.remove(2); } return log.value.n.load(); }
export function change(): int32 { const log = new Arc<Log>(new Log()); let all = new Map<int32, Item>(); all.set(1, new Item(log.clone(), 1)); all.set(2, new Item(log.clone(), 2)); all.set(1, new Item(log.clone(), 3)); all[2] = new Item(log.clone(), 4); all.clear(); return log.value.n.load(); }
export function replace(): int32 { const log = new Arc<Log>(new Log()); let all = new Map<int32, Item>(); all.set(1, new Item(log.clone(), 1)); { const old = all.replace(1, new Item(log.clone(), 3)); log.value.n.store(7); } return log.value.n.load(); }