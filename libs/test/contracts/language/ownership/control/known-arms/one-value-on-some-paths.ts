import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
class K { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @drop close(this: mut<K>): void { this.log.value.n.store(this.log.value.n.load() + 1); } }
function settle(x: owned<Tx | K>, c: boolean): int32 { if (is<Tx>(x)) move(x).end(); else if (c) take(move(x)); return 1; }
function take(k: owned<K>): void {}
export function run(c: boolean): int32 { const log = new Arc<Log>(new Log()); settle(new K(log), c); return log.value.n.load(); }