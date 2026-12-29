import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class R { log: Arc<Atomic<int32>>; k: int32; constructor(log: Arc<Atomic<int32>>, k: int32) { this.log = log.clone(); this.k = k; } @drop end(this: mut<R>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
function fail(n: int32): R { throw new Error(`${n}`); }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); try { let a: R[] = [new R(log, 1), new R(log, 2)]; const l = [new R(log, 3), ...move(a), new R(log, 4), fail(1)]; } catch {} return log.value.load(); }