class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
class X { log: Shared<Log>; constructor(log: Shared<Log>) { this.log = copy(log); } @drop end(this: mut<X>): void { this.log.value.n.store(this.log.value.n.load() + 1); } }
class K { n: int32; constructor(n: int32) { this.n = n; } }
function f<T extends Copyable>(a: mut<T | K | null>): void { if (is<K>(a)) return; a = new K(4); }
export function run(): int32 { const log = new Shared<Log>(new Log()); let a: Shared<X> | K | null = new Shared<X>(new X(log)); f<Shared<X>>(a); return log.value.n.load(); }