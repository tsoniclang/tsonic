import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class R { log: Arc<Atomic<int32>>; k: int32; constructor(log: Arc<Atomic<int32>>, k: int32) { this.log = log.clone(); this.k = k; } @drop end(this: mut<R>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); { let a: R[] = [new R(log, 1), new R(log, 2)]; const l = [...move(a), new R(log, 3)]; } return log.value.load(); }