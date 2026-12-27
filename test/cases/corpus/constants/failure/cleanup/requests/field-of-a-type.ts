class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Shared<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class Box<N extends comptime<int32>> { log: Shared<Log>; constructor(log: Shared<Log>) { this.log = copy(log); } @drop end(this: mut<Box<N>>): void { if (comptime(N === 0)) add(this.log, 1); else add(this.log, comptime(N + 1)); } }
class Held<T> { t: T; constructor(t: owned<T>) { this.t = move(t); } }
export function run(): int32 { const log = new Shared<Log>(new Log()); { const h = new Held<Box<3>>(new Box<3>(log)); } return log.value.n.load(); }