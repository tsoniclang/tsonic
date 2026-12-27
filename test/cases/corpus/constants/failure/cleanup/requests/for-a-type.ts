class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Shared<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
function size<T>(): int32 { return 4; }
class T1<T> { log: Shared<Log>; constructor(log: Shared<Log>) { this.log = copy(log); } @drop end(this: mut<T1<T>>): void { add(this.log, comptime(size<T>())); } }
export function run(): int32 { const log = new Shared<Log>(new Log()); { const a = new T1<string>(log); } return log.value.n.load(); }