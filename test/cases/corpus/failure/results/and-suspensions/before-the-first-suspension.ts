class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
type Logs = Shared<Log>;
function add(log: Logs, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class K { log: Logs; d: int32; constructor(log: Logs, d: int32) { this.log = copy(log); this.d = d; } @drop end(this: mut<K>): void { add(this.log, this.d); } }
async function none(): Task<void> {}
async function start(): Task<void> { try { await none(); } finally { throw new Error("x"); } }
async function f(log: owned<Logs>): Task<void> { const k = new K(log, 1); throw new Error("f"); }
export async function run(): Task<int32> { const log = new Shared<Log>(new Log()); const o = new K(log, 4); try { const i = new K(log, 2); await f(copy(log)); add(log, 9); } catch { add(log, 3); } return log.value.n.load(); }