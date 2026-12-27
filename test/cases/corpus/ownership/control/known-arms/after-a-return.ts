class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class Tx { constructor() {} @finish end(this: owned<Tx>): void {} }
class K { log: Shared<Log>; constructor(log: Shared<Log>) { this.log = copy(log); } @drop close(this: mut<K>): void { this.log.value.n.store(this.log.value.n.load() + 1); } }
function settle(x: owned<Tx | K | null>): void { if (is<Tx>(x)) { move(x).end(); return; } if (x === null) return; }
export function run(): int32 { const log = new Shared<Log>(new Log()); settle(new K(log)); settle(null); return log.value.n.load(); }