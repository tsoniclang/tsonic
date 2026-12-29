import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class D { log: Arc<Atomic<int32>>; k: int32; constructor(log: owned<Arc<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<D>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); a: for (let i: int32 = 1; i < 3; i += 1) { const d = new D(log.clone(), i); while (true) { const e = new D(log.clone(), 5); if (i === 1) continue a; break a; } } return log.value.load(); }