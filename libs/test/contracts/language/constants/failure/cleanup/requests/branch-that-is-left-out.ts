import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
class Bad<N extends comptime<int32>> { x: int32; constructor() { this.x = 0; } @drop end(this: mut<Bad<N>>): void { this.x = comptime(1 / N); } }
function p<T>(x: T, log: Arc<Log>): void { if (is<string>(x)) { const b = new Bad<0>(); } add(log, 6); }
export function run(): int32 { const log = new Arc<Log>(new Log()); { p<int32>(1, log); } return log.value.n.load(); }