import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
function note(log: Arc<Atomic<int32>>, k: int32): void { log.value.store(log.value.load() * 10 + k); }
class R { log: Arc<Atomic<int32>>; k: int32; constructor(log: Arc<Atomic<int32>>, k: int32) { this.log = log.clone(); this.k = k; } @drop end(this: mut<R>): void { note(this.log, this.k); } }
function* g(log: owned<Arc<Atomic<int32>>>): Sequence<int32> { const l = [new R(log, 1), new R(log, 2)]; for (const r of l) { const own = new R(log, 5); try { yield 1; throw new Error("x"); } finally { note(log, r.k + 6); } } }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); try { for (const n of g(log.clone())) note(log, 3); } catch { note(log, 9); } return log.value.load(); }