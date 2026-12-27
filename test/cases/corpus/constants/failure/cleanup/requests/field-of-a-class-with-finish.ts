class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Shared<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class Box<N extends comptime<int32>> { log: Shared<Log>; constructor(log: Shared<Log>) { this.log = copy(log); } @drop end(this: mut<Box<N>>): void { if (comptime(N === 0)) add(this.log, 1); else add(this.log, comptime(N + 1)); } }
class Fin<N extends comptime<int32>> { b: Box<N>; constructor(log: Shared<Log>) { this.b = new Box<N>(log); } @finish end(this: owned<Fin<N>>): void { add(this.b.log, comptime(N + 2)); } }
export function run(): int32 { const log = new Shared<Log>(new Log()); { const c = new Fin<4>(log); move(c).end(); } return log.value.n.load(); }