import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Logs = Arc<Log>;
function add(log: Logs, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class K { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = log.clone(); this.d = d; } @drop end(this: mut<K>): void { add(this.log, this.d); } }
class Tx { log: Logs; constructor(log: Logs) { this.log = log.clone(); } @finish end(this: owned<Tx>): void { add(this.log, 1); } }
function f(x: owned<Tx | K | null>, log: Logs): void { if (is<Tx>(x)) move(x).end(); add(log, 3); }
export function run(): int32 { const log = new Arc<Log>(new Log()); f(null, log); f(new K(log, 2), log); f(null, log); return log.value.n.load(); }