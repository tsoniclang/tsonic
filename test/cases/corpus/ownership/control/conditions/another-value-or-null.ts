class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Shared<Log>, d: int32): void { log.value.n.store(log.value.n.load() + d); }
class Tx { log: Shared<Log>; constructor(log: Shared<Log>) { this.log = copy(log); } @finish end(this: owned<Tx>): void { add(this.log, 100); } }
class K { log: Shared<Log>; constructor(log: Shared<Log>) { this.log = copy(log); } @drop end(this: mut<K>): void { add(this.log, 1); } }
export function f(x: owned<Tx | K | null>, a: boolean, b: boolean): void { const y: K | null = null; if (y === null || x === null) return; if (is<Tx>(x)) move(x).end(); }