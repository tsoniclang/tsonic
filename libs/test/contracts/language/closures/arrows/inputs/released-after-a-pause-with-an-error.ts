import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Item { log: Arc<Atomic<int32>>; k: int32; constructor(log: owned<Arc<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<Item>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
async function pause(): Task<int32> { return 1; }
async function each(log: owned<Arc<Atomic<int32>>>, call: (a: owned<int32>, t: owned<Item>, u: owned<Item>) => Task<int32>): Task<void> { try { await call(1, new Item(log.clone(), 4), new Item(log.clone(), 5)); } catch { log.value.store(log.value.load() * 10 + 9); } }
export async function run(): Task<int32> { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); await each(log.clone(), async x => { await pause(); throw new Error("no"); }); const one = log.value.load(); log.value.store(0); await each(log.clone(), async (x, t, u) => { await pause(); throw new Error("no"); }); return one * 10000 + log.value.load(); }