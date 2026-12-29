import { Arc } from "common:arc";
import { Atomic } from "common:atomic";
class Log { n: Atomic<int32>; constructor() { this.n = new Atomic<int32>(0); } }
function add(log: Arc<Log>, d: int32): void { log.value.n.store(log.value.n.load() * 10 + d); }
function inc<N extends comptime<int32>>(): int32 { return comptime(N + 1); }
class Nest<N extends comptime<int32>> { log: Arc<Log>; constructor(log: Arc<Log>) { this.log = log.clone(); } @drop end(this: mut<Nest<N>>): void { add(this.log, comptime(comptime(N + 1) + inc<N>())); } }
export function run(): int32 { const log = new Arc<Log>(new Log()); { const a = new Nest<1>(log); } return log.value.n.load(); }