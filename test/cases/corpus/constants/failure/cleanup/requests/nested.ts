class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Shared<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
function inc<N extends comptime<int32>>(): int32 { return comptime(N + 1); }
class Nest<N extends comptime<int32>> { log: Shared<Log>; constructor(log: Shared<Log>) { this.log = copy(log); } @drop end(this: mut<Nest<N>>): void { add(this.log, comptime(comptime(N + 1) + inc<N>())); } }
export function run(): int32 { const log = new Shared<Log>(new Log()); { const a = new Nest<1>(log); } return log.value.n.load(); }