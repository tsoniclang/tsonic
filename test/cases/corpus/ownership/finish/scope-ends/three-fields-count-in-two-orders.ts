class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class K { log: Shared<Log>; d: int32; constructor(log: Shared<Log>, d: int32) { this.log = copy(log); this.d = d; } @drop end(this: mut<K>): void { this.log.value.n.store(this.log.value.n.load() * 10 + this.d); } }
class T { x: K; y: K; z: K; last: K; constructor(log: Shared<Log>, b: boolean) {
  if (b) { this.x = new K(log, 1); this.y = new K(log, 2); this.z = new K(log, 3); }
  else { this.z = new K(log, 3); this.x = new K(log, 1); this.y = new K(log, 2); }
  if (log.value.n.load() === 0) throw new Error("no"); this.last = new K(log, 4); } }
export function run(b: boolean): int32 { const log = new Shared<Log>(new Log()); try { const k = new T(log, b); } catch { return log.value.n.load(); } return log.value.n.load() + 1000; }