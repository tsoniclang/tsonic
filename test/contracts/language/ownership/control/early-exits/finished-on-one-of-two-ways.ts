import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Logs = Arc<Log>;
function add(log: Logs, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class K { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = log.clone(); this.d = d; } @drop end(this: mut<K>): void { add(this.log, this.d); } }
class Tx { log: Logs; constructor(log: Logs) { this.log = log.clone(); } @finish end(this: owned<Tx>): void { add(this.log, 1); } }
export function f(x: owned<Tx | K>, a: boolean): void { if (is<Tx>(x)) { if (a) move(x).end(); } }