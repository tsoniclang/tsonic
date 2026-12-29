import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, d: int32): void { log.value.n.store(log.value.n.load() + d); }
class Tx { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @finish end(this: owned<Tx>): void { add(this.log, 100); } }
class K { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @drop end(this: mut<K>): void { add(this.log, 1); } }
function fill(x: mut<Tx | K | null>, log: Arc<Log>): void { if (!is<Tx>(x)) x = new Tx(log); }
export function run(): int32 { const log = new Arc<Log>(new Log()); let x: Tx | K | null = new K(log); fill(x, log); fill(x, log); if (is<Tx>(x)) move(x).end(); return log.value.n.load(); }