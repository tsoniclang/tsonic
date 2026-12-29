import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Logs = Arc<Log>;
function add(log: Logs, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class K { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = log.clone(); this.d = d; } @drop end(this: mut<K>): void { add(this.log, this.d); } }
function trace<T extends int32 | float64>(x: T): int32 { const log = new Arc<Log>(new Log()); try { const k = new K(log, 1); const j = new K(log, 2); const y = int64(x); log.value.n.store(3); } catch { add(log, 4); } return log.value.n.load(); }
export function run(): int32[] { return [trace(1.0e30), trace(int32(1))]; }