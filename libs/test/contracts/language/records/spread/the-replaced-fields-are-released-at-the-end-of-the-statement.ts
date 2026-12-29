import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class R { log: Arc<Atomic<int32>>; k: int32; constructor(log: Arc<Atomic<int32>>, k: int32) { this.log = log.clone(); this.k = k; } @drop end(this: mut<R>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
function mark(log: Arc<Atomic<int32>>, n: int32): int32 { log.value.store(log.value.load() * 10 + n); return n; }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); { const p = { a: new R(log, 1), b: new R(log, 2), c: new R(log, 3) }; const q = { ...move(p), a: mark(log, 4), c: mark(log, 5) }; mark(log, 6); } return log.value.load(); }