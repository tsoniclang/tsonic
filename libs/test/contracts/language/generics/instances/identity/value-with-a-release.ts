import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class X { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @drop end(this: mut<X>): void { this.log.value.n.store(this.log.value.n.load() + 1); } }
class K { n: int32; constructor(n: int32) { this.n = n; } }
function f<T extends Clone>(a: mut<T | K | null>): void { if (is<K>(a)) return; a = new K(4); }
export function run(): int32 { const log = new Arc<Log>(new Log()); let a: Arc<X> | K | null = new Arc<X>(new X(log)); f<Arc<X>>(a); return log.value.n.load(); }