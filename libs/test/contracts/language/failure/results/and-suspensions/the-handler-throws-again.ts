import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Logs = Arc<Log>;
function add(log: Logs, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class K { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = log.clone(); this.d = d; } @drop end(this: mut<K>): void { add(this.log, this.d); } }
async function none(): Task<void> {}
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
async function f(log: owned<Logs>): Task<void> { const k = new K(log, 2); try { const i = new K(log, 1); await none(); throw new Error("f"); } catch (e) { await none(); throw move(e); } }
export async function run(): Task<int32> { const log = new Arc<Log>(new Log()); try { await f(log.clone()); } catch (e) { if (e.message === "f") add(log, 3); } return log.value.n.load(); }