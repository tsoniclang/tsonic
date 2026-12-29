import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class D { log: Arc<Atomic<int32>>; k: int32; constructor(log: owned<Arc<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<D>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
function* rows(log: owned<Arc<Atomic<int32>>>): Sequence<int32> { const d = new D(log.clone(), 7); yield 1; yield 2; yield 3; }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); let n: int32 = 0; a: for (let i: int32 = 0; i < 2; i += 1) { for (const r of rows(log.clone())) { n += r; if (r === 2) continue a; } } return log.value.load() * 100 + n; }