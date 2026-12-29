import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
function size<T>(): int32 { return 4; }
class T1<T> { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @drop end(this: mut<T1<T>>): void { add(this.log, comptime(size<T>())); } }
export function run(): int32 { const log = new Arc<Log>(new Log()); { const a = new T1<string>(log); } return log.value.n.load(); }