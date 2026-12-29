import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, d: int32): void { log.value.n.store(log.value.n.load() + d); }
class Tx { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @finish end(this: owned<Tx>): void { add(this.log, 100); } }
class K { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @drop end(this: mut<K>): void { add(this.log, 1); } }
export function f(x: owned<Tx | K | null>, a: boolean, b: boolean): void { if ((a || b) && (x === null || is<K>(x))) return; if (is<Tx>(x)) move(x).end(); }
export function run(): int32 { const log = new Arc<Log>(new Log()); for (const a of [true, false]) for (const b of [true, false]) { f(new Tx(log), a, b); f(new K(log), a, b); f(null, a, b); } return log.value.n.load(); }