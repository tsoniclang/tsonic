import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class R { log: Arc<Atomic<int32>>; k: int32; constructor(log: Arc<Atomic<int32>>, k: int32) { this.log = log.clone(); this.k = k; } @drop end(this: mut<R>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
export function run(i: uint32): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); let failed: int32 = 0; try { let l: R[] = [new R(log, 1)]; l.insert(i, new R(log, 2)); } catch { failed = 100; } return log.value.load() + failed; }