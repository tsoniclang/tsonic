import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
function note(log: Arc<Atomic<int32>>, k: int32): void { log.value.store(log.value.load() * 10 + k); }
class R { log: Arc<Atomic<int32>>; k: int32; constructor(log: Arc<Atomic<int32>>, k: int32) { this.log = log.clone(); this.k = k; } @drop end(this: mut<R>): void { note(this.log, this.k); } }
function* g(log: owned<Arc<Atomic<int32>>>): Sequence<int32> { for (const r of [new R(log, 1), new R(log, 2)]) { yield 1; note(log, r.k + 6); } note(log, 9); }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); for (const n of g(log.clone())) { note(log, 3); } return log.value.load(); }