import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class D { log: Arc<Atomic<int32>>; k: int32; constructor(log: owned<Arc<Atomic<int32>>>, k: int32) { this.log = move(log); this.k = k; } @drop close(this: mut<D>): void { this.log.value.store(this.log.value.load() * 10 + this.k); } }
export function run(): int32 { const log = new Arc<Atomic<int32>>(new Atomic<int32>(0)); { let r: D | null = null; r ??= new D(log.clone(), 1); r ??= new D(log.clone(), 2); } return log.value.load(); }