import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Logs = Arc<Log>;
function add(log: Logs, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class K { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = log.clone(); this.d = d; } @drop end(this: mut<K>): void { add(this.log, this.d); } }
class Tx { log: Logs; constructor(log: Logs) { this.log = log.clone(); } @finish close(this: owned<Tx>): void { add(this.log, 1); } }
class Box<T> { item: T; constructor(item: owned<T>) { this.item = move(item); } }
function f<T extends Clone>(x: owned<Box<T> | Tx | null>, log: Logs): void { if (!is<Tx>(x)) return; move(x).close(); add(log, 4); }
export function run(): int32 { const log = new Arc<Log>(new Log()); f<Arc<K>>(null, log); f<Arc<K>>(new Tx(log), log); f<Arc<K>>(new Box<Arc<K>>(new Arc<K>(new K(log, 2))), log); return log.value.n.load(); }